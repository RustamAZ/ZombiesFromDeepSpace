import { Ray, Scene, Vector3, type AbstractMesh } from '@babylonjs/core';

export class Aiming {
  constructor(private readonly scene: Scene) { }

  at(aim: Ray, center: Vector3, radius: number, ownCollider?:AbstractMesh): boolean {
    const offset = center.subtract(aim.origin);
    const along = Vector3.Dot(offset, aim.direction);
    if (along <= 0) return false;
    const miss = offset.lengthSquared() - along * along;
    if (miss > radius * radius) return false;
    const entry = Math.max(0, along - Math.sqrt(Math.max(0, radius * radius - miss)));
    const obstruction = this.scene.pickWithRay(new Ray(aim.origin, aim.direction, entry), mesh =>
      mesh!==ownCollider && mesh.isPickable && mesh.checkCollisions && mesh.isEnabled() && !mesh.metadata?.voxelDebris);
    return !obstruction?.hit;
  }
}
