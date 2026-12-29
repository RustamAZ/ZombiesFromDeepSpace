import { type Mesh, MeshBuilder, Quaternion, Ray, Scene, Vector3 } from '@babylonjs/core';
import type { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { attachPhysicalBlocker } from '../../../systems/movement/physicalBlocker';
import { nonVoxelDebrisCollideMask } from '../../../systems/destruction/physicsCollisionGroups';

export class ZombieCollisionBody {
  enableProjectileHits(): void {
    // The animation owns the pose. Havok can lag a simulation tick on a slow frame.
    this.collisionAggregate.body.disableSync=true;
    this.collisionBody.isPickable=true;
  }

  get mesh(): Mesh { return this.collisionBody; }
  private readonly collisionBody: Mesh;
  private readonly collisionAggregate: PhysicsAggregate;
  private readonly collisionHalfWidth: number;
  private readonly collisionHalfDepth: number;

  constructor(scene: Scene, spawn: Vector3, width: number, depth: number, private readonly config: {height:number; cell:number; collisionPadding:number}) {
    this.collisionHalfWidth = (width + this.config.collisionPadding) / 2;
    this.collisionHalfDepth = (depth + this.config.collisionPadding) / 2;
    this.collisionBody = MeshBuilder.CreateBox('zombie-body-blocker', {
      width: this.collisionHalfWidth * 2, height: this.config.height * this.config.cell, depth: this.collisionHalfDepth * 2
    }, scene);
    this.collisionBody.position.set(spawn.x, spawn.y + this.config.height * this.config.cell * 0.5, spawn.z);
    this.collisionBody.isVisible = false;
    this.collisionBody.isPickable = false;
    this.collisionBody.checkCollisions = false;
    this.collisionAggregate = attachPhysicalBlocker(this.collisionBody, { mass: 0, friction: 0, restitution: 0 });
    this.collisionAggregate.body.setMotionType(PhysicsMotionType.ANIMATED);
    this.collisionAggregate.shape.filterCollideMask = nonVoxelDebrisCollideMask;
  }

  /** Stable strike surface even after the visible voxel shell has holes. */
  getMeleeContact(ray: Ray): { distance: number; point: Vector3; normal: Vector3 } | undefined {
    const center = this.collisionBody.position;
    const yaw = this.collisionBody.rotation.y;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const ox = ray.origin.x - center.x, oz = ray.origin.z - center.z;
    const axes = [
      {
        origin: ox * cos - oz * sin, direction: ray.direction.x * cos - ray.direction.z * sin,
        half: this.collisionHalfWidth, normal: new Vector3(1, 0, 0)
      },
      {
        origin: ray.origin.y - center.y, direction: ray.direction.y,
        half: this.config.height * this.config.cell * 0.5, normal: new Vector3(0, 1, 0)
      },
      {
        origin: ox * sin + oz * cos, direction: ray.direction.x * sin + ray.direction.z * cos,
        half: this.collisionHalfDepth, normal: new Vector3(0, 0, 1)
      }
    ];
    let entry = 0, exit = Number.POSITIVE_INFINITY;
    let localNormal: Vector3 | undefined;
    for (const axis of axes) {
      if (Math.abs(axis.direction) < 1e-8) {
        if (Math.abs(axis.origin) > axis.half) return undefined;
        continue;
      }
      const first = (-axis.half - axis.origin) / axis.direction;
      const second = (axis.half - axis.origin) / axis.direction;
      const near = Math.min(first, second), far = Math.max(first, second);
      if (near > entry) {
        entry = near;
        localNormal = axis.normal.scale(first < second ? -1 : 1);
      }
      exit = Math.min(exit, far);
      if (entry > exit) return undefined;
    }
    const point = ray.origin.add(ray.direction.scale(entry));
    const normal = localNormal
      ? new Vector3(localNormal.x * cos + localNormal.z * sin, localNormal.y,
        -localNormal.x * sin + localNormal.z * cos)
      : ray.direction.negate();
    return { distance: entry, point, normal };
  }

  setPose(feet: Vector3, colliderYaw: number, centeringCell: number): void {
    const offset = -centeringCell * 0.5;
    const cos = Math.cos(colliderYaw), sin = Math.sin(colliderYaw);
    const x = feet.x + offset * (cos + sin);
    const y = feet.y + this.config.height * this.config.cell * 0.5;
    const z = feet.z + offset * (cos - sin);
    if (this.collisionBody.position.x !== x || this.collisionBody.position.y !== y ||
      this.collisionBody.position.z !== z || this.collisionBody.rotation.y !== colliderYaw) {
      this.collisionBody.position.set(x, y, z);
      this.collisionBody.rotation.y = colliderYaw;
      const rotation=Quaternion.FromEulerAngles(0, colliderYaw, 0);
      this.collisionBody.rotationQuaternion?.copyFrom(rotation);
      if(this.collisionBody.isPickable)this.collisionBody.computeWorldMatrix(true);
      this.collisionAggregate.body.setTargetTransform(this.collisionBody.position,rotation);
    }

  }

  dispose(): void {
    this.collisionAggregate.dispose();
    this.collisionBody.dispose();
  }
}
