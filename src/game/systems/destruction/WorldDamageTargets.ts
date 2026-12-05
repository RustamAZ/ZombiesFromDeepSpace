import { type AbstractMesh, Vector3 } from '@babylonjs/core';
import { VoxelDamageTarget } from './VoxelDamageTarget';
import type { BlastTarget, Impact, ProjectileContact } from '../../entities/projectiles/Projectile';

interface BlastActor {
  readonly state: string;
  readonly target: VoxelDamageTarget;
  aimPointToRef(out: Vector3): Vector3;
}

export class WorldDamageTargets {
  private readonly targets = new Set<VoxelDamageTarget>();
  private readonly enemies = new Set<BlastActor>();
  private readonly enemyTargets = new Set<VoxelDamageTarget>();
  private readonly enemyMeshOwners = new WeakMap<AbstractMesh, BlastActor>();

  registerDoor(target: VoxelDamageTarget): void {
    this.targets.add(target);
  }

  removeDoor(target: VoxelDamageTarget): void {
    this.targets.delete(target);
  }

  registerActor(actor: BlastActor, meshes: readonly AbstractMesh[]): void {
    this.targets.add(actor.target);
    for (const mesh of meshes) this.enemyMeshOwners.set(mesh, actor);
    this.enemies.add(actor);
    this.enemyTargets.add(actor.target);
  }

  removeActor(actor: BlastActor, meshes: readonly AbstractMesh[]): void {
    for (const mesh of meshes) this.enemyMeshOwners.delete(mesh);
    this.targets.delete(actor.target);
    this.enemyTargets.delete(actor.target);
    this.enemies.delete(actor);
  }

  ownerOf(mesh: AbstractMesh): VoxelDamageTarget | undefined {
    return this.enemyMeshOwners.get(mesh)?.target;
  }

  isEnemyHitMesh(mesh: AbstractMesh): boolean {
    return this.enemyMeshOwners.has(mesh);
  }

  get hasActors(): boolean { return this.enemies.size > 0; }

  isLivingEnemyMesh(mesh: AbstractMesh): boolean {
    const actor = this.enemyMeshOwners.get(mesh);
    return !!actor && actor.state !== 'dead';
  }

  hit({ mesh, point, direction, normal }: ProjectileContact, impact: Impact, hitEnemies = true): boolean {
    // Resolve hits on existing debris first. Nothing created by this shot can be hit twice.
    let affected = false;
    const directEnemy = this.ownerOf(mesh);
    if (hitEnemies) {
      for (const target of this.targets) {
        if (target.model.hitLooseDebris(mesh, point, direction, impact.impactRadius)) affected = true;
      }
    }
    for (const target of this.targets) {
      if (this.enemyTargets.has(target) && (!hitEnemies || directEnemy !== target)) continue;
      const confirmed = directEnemy === target;
      if (!confirmed && !target.mayIntersectSphere(point, impact.impactRadius)) continue;
      if (!(confirmed ? target.hitConfirmed(point, normal, impact) : target.hit(point, normal, impact))) continue;
      affected = true;
    }
    return affected;
  }

  targetsInBlast(contact: ProjectileContact, radius: number): BlastTarget[] {
    const targets: BlastTarget[] = [];
    const directTarget = this.ownerOf(contact.mesh);
    const aim = Vector3.Zero();
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      if (enemy.target === directTarget) {
        targets.push({ hit: impact => enemy.target.hitConfirmed(contact.point, contact.normal, impact) });
        continue;
      }
      enemy.aimPointToRef(aim);
      if (Vector3.DistanceSquared(aim, contact.point) > radius * radius) continue;
      const normal = contact.point.subtract(aim);
      if (normal.lengthSquared() < 0.000001) normal.copyFrom(contact.normal);
      else normal.normalize();
      targets.push({ hit: impact => enemy.target.hitFromBlast(contact.point, normal, impact, radius) });
    }
    return targets;
  }
}
