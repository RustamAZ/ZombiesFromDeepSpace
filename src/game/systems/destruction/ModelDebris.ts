import { type AbstractMesh, Color3, Mesh, Scene, Vector3 } from '@babylonjs/core';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { VoxelDebrisController } from './VoxelDebrisController';
import { BatchedDebrisCube, DebrisCubeBatch } from './DebrisCubeBatch';
import { shooterDebrisConfig } from './destructionConfig';
import { voxelDebrisMembership } from './physicsCollisionGroups';
import type { CellFinish, VoxelSurface } from './VoxelSurface';

type Debris = {
  mesh: Mesh | BatchedDebrisCube;
  aggregate?: Pick<PhysicsAggregate, 'body' | 'dispose'>;
  mass: number;
  fallbackVelocity?: Vector3;
  fallbackAngularVelocity?: Vector3;
};

export class ModelDebris {
  private readonly physicalDebris = new Set<Debris>();
  private readonly probeVelocity = Vector3.Zero();
  floorY = 0;

  constructor(private readonly scene: Scene, private readonly voxelSize: number,
    private readonly debrisController: VoxelDebrisController, private readonly owner: object) { }

  hitLooseDebris(picked: AbstractMesh, point: Vector3, direction: Vector3, radius: number): boolean {
    let affected = false;
    for (const item of this.physicalDebris) {
      if (!item.aggregate) continue;
      const center = item.mesh.position;
      if (picked !== item.mesh && Vector3.DistanceSquared(point, center) > radius * radius) continue;
      const radial = center.subtract(point).normalize();
      const kick = radial.add(direction.scale(0.8));
      kick.y += 0.35;
      item.aggregate.body.applyImpulse(kick.normalize().scaleInPlace(item.mass * shooterDebrisConfig.looseHitKickSpeed),
        picked === item.mesh ? point : center);
      affected = true;
    }
    return affected;
  }

  register(mesh: Debris['mesh'], kind: 'chip'|'section', mass: number, velocity: Vector3, spin: Vector3,
    createBody?: () => Debris['aggregate'], cubeColor?: Color3, surface?: VoxelSurface, finish?: CellFinish): void {
    mesh.computeWorldMatrix(true);
    const item: Debris = { mesh, mass, aggregate: createBody?.() };
    if (item.aggregate?.body.shape)
      item.aggregate.body.shape.filterMembershipMask = voxelDebrisMembership;
    if (mesh instanceof Mesh) {
      mesh.metadata = { ...mesh.metadata, voxelDebris: true };
      mesh.isPickable = mesh.checkCollisions = !!item.aggregate;
    }
    item.aggregate?.body.setLinearDamping(0.12);
    item.aggregate?.body.setAngularDamping(0.42);
    item.aggregate?.body.setLinearVelocity(velocity);
    item.aggregate?.body.setAngularVelocity(spin);
    if (!item.aggregate) {
      item.fallbackVelocity = velocity.clone();
      item.fallbackAngularVelocity = spin.clone();
    } else this.physicalDebris.add(item);
    let restingProbes = 0;
    this.debrisController.register(() => {
      this.physicalDebris.delete(item);
      item.aggregate?.dispose();
      item.aggregate = undefined;
      item.mesh.dispose();
    }, settled => {
      this.physicalDebris.delete(item);
      if (!settled) {
        item.fallbackVelocity = item.aggregate?.body.getLinearVelocity() ?? Vector3.Zero();
        item.fallbackAngularVelocity = item.aggregate?.body.getAngularVelocity() ?? Vector3.Zero();
      }
      item.aggregate?.dispose();
      item.aggregate = undefined;
      const oldMesh = item.mesh;
      if (!(oldMesh instanceof Mesh)) return;
      oldMesh.isPickable = oldMesh.checkCollisions = false;
      if (cubeColor !== undefined && this.scene.getEngine().getCaps().instancedArrays) {
        item.mesh = DebrisCubeBatch.forScene(this.scene,surface).add(oldMesh.position, this.voxelSize,
          cubeColor, oldMesh, finish);
        oldMesh.dispose();
      }
    }, dt => {
      const velocity = item.fallbackVelocity;
      const angularVelocity = item.fallbackAngularVelocity;
      if (!velocity || !angularVelocity) return;
      const mesh = item.mesh;

      velocity.y -= shooterDebrisConfig.fallbackGravity * dt;
      const airDamping = Math.exp(-shooterDebrisConfig.fallbackAirDamping * dt);
      velocity.x *= airDamping;
      velocity.z *= airDamping;
      mesh.position.addInPlace(velocity.scale(dt));
      mesh.rotation.addInPlace(angularVelocity.scale(dt));
      mesh.computeWorldMatrix(true);

      const bottom = mesh.getBoundingInfo().boundingBox.minimumWorld.y;
      const ground=this.debrisController.groundHeight?.(mesh.position.x,mesh.position.z) ?? this.floorY;
      if (bottom > ground) return;

      mesh.position.y += ground - bottom;
      if (mesh instanceof BatchedDebrisCube) mesh.computeWorldMatrix();
      velocity.y = 0;
      const groundDamping = Math.exp(-shooterDebrisConfig.fallbackGroundDamping * dt);
      velocity.x *= groundDamping;
      velocity.z *= groundDamping;
      angularVelocity.scaleInPlace(Math.exp(-shooterDebrisConfig.fallbackAngularDamping * dt));
      if (velocity.lengthSquared() < shooterDebrisConfig.fallbackSettleSpeed ** 2 &&
        angularVelocity.lengthSquared() < shooterDebrisConfig.fallbackSettleSpeed ** 2) {
        item.fallbackVelocity = undefined;
        item.fallbackAngularVelocity = undefined;
      }
    }, () => {
      const camera = this.scene.activeCamera;
      const visual = item.mesh;
      if (!camera) return false;
      if (visual instanceof BatchedDebrisCube) return camera.isInFrustum(visual.getBoundingInfo());
      return visual.isEnabled() && visual.isVisible && camera.isInFrustum(visual);
    }, !!item.aggregate, () => item.mesh.position.clone(), (point, scale) => {
      const mesh = item.mesh;
      mesh.position.copyFrom(point);
      mesh.scaling.setAll(Math.max(0.001, scale));
      if (mesh instanceof BatchedDebrisCube) mesh.computeWorldMatrix();
    }, this.owner, () => item.mesh instanceof BatchedDebrisCube, {section:kind === 'section', isSettled:cubeColor && item.aggregate ? () => {
      // Keep stacked or airborne chips dynamic so they can fall if their support moves.
      const body = item.aggregate!.body, velocity = this.probeVelocity;
      body.getLinearVelocityToRef(velocity);
      let still = velocity.lengthSquared() < shooterDebrisConfig.fallbackSettleSpeed ** 2;
      if (still) {
        body.getAngularVelocityToRef(velocity);
        still = velocity.lengthSquared() < shooterDebrisConfig.fallbackSettleSpeed ** 2 &&
          item.mesh.getBoundingInfo().boundingBox.minimumWorld.y <=
            (this.debrisController.groundHeight?.(item.mesh.position.x,item.mesh.position.z) ?? this.floorY) + 0.02;
      }
      restingProbes = still ? restingProbes + 1 : 0;
      return restingProbes >= 2;
    } : undefined});
  }
}
