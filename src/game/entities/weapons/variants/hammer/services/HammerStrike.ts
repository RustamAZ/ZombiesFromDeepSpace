import { Ray, Scene, Vector3 } from '@babylonjs/core';
import type { Enemy } from '../../../../enemies/Enemy';
import type { VoxelDamageTarget } from '../../../../../systems/destruction/VoxelDamageTarget';
import type { Turret } from '../../../../turrets/Turret';
import { SlidingDoor } from '../../../../doors/SlidingDoor';
import type { HandItemActionContext } from '../../../HandItem';
import { hammerAim, type HammerConfig } from '../config';
import { WorldDamageTargets } from '../../../../../systems/destruction/WorldDamageTargets';
import { Aiming } from '../../../../../systems/interaction/Aiming';

interface MeleeTarget extends Pick<Enemy, 'state' | 'ownsMesh'> {
  readonly target: VoxelDamageTarget;
  getMeleeContact(ray: Ray): { distance: number; point: Vector3; normal: Vector3 } | undefined;
}

type Fixture = { kind: 'turret'; target: Turret } | { kind: 'door'; target: SlidingDoor };
type StrikeHit = ({ kind: 'enemy'; target: MeleeTarget; point: Vector3; normal: Vector3 } | Fixture) & { along: number };

export class HammerStrike {
  constructor(private readonly scene: Scene, private readonly aiming: Aiming,
    private readonly enemies: readonly MeleeTarget[], private readonly mannequins: readonly MeleeTarget[],
    private readonly turrets: readonly Turret[], private readonly doors: readonly SlidingDoor[],
    private readonly repairDoor: (door: SlidingDoor) => void,
    private readonly damage: WorldDamageTargets, private readonly canMaintain: () => boolean,
    private readonly repairModule?:(ray:Ray,reach:number)=>boolean) { }

  private fixtures(ray:Ray,reach:number,playerFeet:Vector3){
    const candidates: (Fixture & {along:number})[] = [];
    const consider = (fixture: Fixture, center: Vector3, radius: number) => {
      const offset = center.subtract(ray.origin);
      const along = Vector3.Dot(offset, ray.direction);
      if (along <= 0) return;
      if (fixture.kind === 'turret') {
        if (!fixture.target.isWithinHammerRange(playerFeet)) return;
      } else if (fixture.target.isDamaged) {
        if (!fixture.target.isWithinRepairRange(playerFeet)) return;
      } else if (along > reach) return;
      if (offset.lengthSquared() - along * along > radius * radius || !this.aiming.at(ray, center, radius)) return;
      candidates.push({ ...fixture, along });
    };
    for (const turret of this.turrets)
      consider({ kind: 'turret', target: turret }, turret.position.add(new Vector3(0, hammerAim.turret.height, 0)), hammerAim.turret.radius);
    for (const door of this.doors)
      consider({ kind: 'door', target: door }, door.position.add(new Vector3(0, hammerAim.door.height, 0)), hammerAim.door.radius);
    return candidates;
  }

  canRepairFixture(ray:Ray,reach:number,playerFeet:Vector3){
    const hit=this.fixtures(ray,reach,playerFeet).sort((a,b)=>a.along-b.along)[0];
    if(!hit)return false;
    return hit.kind==='door'?hit.target.isDamaged:hit.target.isDestroyed || hit.target.health<hit.target.maxHealth;
  }

  strike(context: HandItemActionContext, config: HammerConfig, playerFeet: Vector3): boolean {
    const candidates: StrikeHit[] = [];
    const zombies = [...this.enemies, ...this.mannequins]
      .filter(enemy => enemy.state !== 'dead');
    for (const enemy of zombies) {
      const bodyContact = enemy.getMeleeContact(context.aimRay);
      const visualContact = bodyContact ? undefined : this.scene.pickWithRay(
        new Ray(context.aimRay.origin, context.aimRay.direction, config.meleeRange * hammerAim.meshProbeRangeMultiplier),
        mesh => enemy.ownsMesh(mesh)
      );
      if (!bodyContact && (!visualContact?.hit || !visualContact.pickedPoint)) continue;
      const point = bodyContact?.point ?? visualContact!.pickedPoint!;
      const distance = bodyContact?.distance ?? visualContact!.distance;
      const rangeX = point.x - playerFeet.x;
      const rangeZ = point.z - playerFeet.z;
      if (rangeX * rangeX + rangeZ * rangeZ > config.meleeRange * config.meleeRange) continue;
      const obstructionDistance = Math.max(0, distance - 0.01);
      const obstruction = this.scene.pickWithRay(
        new Ray(context.aimRay.origin, context.aimRay.direction, obstructionDistance), mesh => {
          if (!mesh.isEnabled() || !mesh.isPickable || mesh.metadata?.voxelDebris) return false;
          const owner = this.damage.ownerOf(mesh);
          return owner !== enemy.target && (mesh.checkCollisions || owner !== undefined);
        }
      );
      if (obstruction?.hit) continue;
      const normal = bodyContact?.normal ?? visualContact?.getNormal(true) ?? context.aimRay.direction.negate();
      if (Vector3.Dot(normal, context.aimRay.direction) > 0) normal.negateInPlace();
      candidates.push({ along: distance, kind: 'enemy', target: enemy, point: point.clone(), normal });
    }
    candidates.push(...this.fixtures(context.aimRay,config.meleeRange,playerFeet));
    const hit = candidates.sort((a, b) => a.along - b.along)[0];
    if (!hit) return this.canMaintain() && !!this.repairModule?.(context.aimRay,config.meleeRange);
    if (hit.kind === 'enemy') {
      return hit.target.target.hitConfirmed(hit.point, hit.normal, {
        damage: config.damage,
        penetration: config.penetration,
        impactRadius: config.impactRadius,
        knockbackSpeed: config.knockbackSpeed
      });
    }
    const repairPhase = this.canMaintain();
    if (hit.kind === 'door') {
      const door = hit.target;
      if (!repairPhase || !door.isDamaged) return false;
      this.repairDoor(door);
      return true;
    }
    const turret = hit.target;
    if (turret.isDestroyed) {
      if (!repairPhase) return false;
      turret.rebuildEmpty();
      return true;
    }
    if (repairPhase && turret.health < turret.maxHealth) {
      turret.repair(turret.maxHealth);
      return true;
    }
    turret.boostFireRate(config.turretFireRateMultiplier, config.turretBoostDurationSeconds, context.timeSeconds);
    return true;
  }
}
