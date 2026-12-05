import { AbstractMesh, Color3, Mesh, MeshBuilder, Ray, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Projectile, ProjectileImpactContext } from '../../entities/projectiles/Projectile';
import { ProjectileEffects } from '../../entities/projectiles/ProjectileEffects';

type Flight = {
  mesh: Mesh;
  remaining: number;
  projectile: Projectile;
};

export class ProjectileSystem {
  private readonly active: Flight[] = [];
  private readonly material: StandardMaterial;
  private readonly effects: ProjectileEffects;
  private readonly impactContext: ProjectileImpactContext;

  constructor(private readonly scene: Scene, world: Omit<ProjectileImpactContext,'burst'>,
    private readonly onImpact:()=>void = () => {},
    private readonly isEnemyHitMesh:(mesh:AbstractMesh)=>boolean = () => false) {
    this.material = new StandardMaterial('charge', scene);
    this.material.emissiveColor = Color3.FromHexString('#FFDB47');
    this.effects = new ProjectileEffects(scene, this.material);
    this.impactContext = { ...world, burst: (point,effect) => this.effects.burst(point,effect) };
  }

  firstHit(ray: Ray) {
    const hit = this.scene.pickWithRay(ray, mesh => mesh.isPickable && mesh.isEnabled() &&
      (mesh.checkCollisions || this.isEnemyHitMesh(mesh)));
    return hit?.hit && hit.distance <= ray.length ? hit : null;
  }

  impactAlong(ray: Ray, projectile: Projectile): boolean {
    const hit = this.firstHit(ray);
    if (!hit?.pickedMesh || !hit.pickedPoint) return false;
    const normal = hit.getNormal(true, false) ?? ray.direction.negate();
    if (Vector3.Dot(normal, ray.direction) > 0) normal.negateInPlace();
    projectile.onImpact({mesh:hit.pickedMesh,point:hit.pickedPoint,direction:ray.direction,normal}, this.impactContext);
    this.onImpact();
    return true;
  }

  launch(origin: Vector3, projectile: Projectile): void {
    const mesh = MeshBuilder.CreateBox('cube-charge', { size: projectile.config.cubeSize }, this.scene);
    mesh.position.copyFrom(origin);
    mesh.material = this.material;
    mesh.isPickable = false;
    this.active.push({ mesh, remaining: projectile.config.range, projectile });
  }

  update(dt: number): void {
    this.effects.update(dt);
    for (let i = this.active.length - 1; i >= 0; i--) {
      const shot = this.active[i];
      const { projectile } = shot;
      const distance = Math.min(shot.remaining, projectile.config.speedUnitsPerSecond * dt);
      const ray = new Ray(shot.mesh.position, projectile.direction, distance);
      if (!this.impactAlong(ray, projectile) && shot.remaining > distance) {
        shot.mesh.position.addInPlace(projectile.direction.scale(distance));
        shot.mesh.rotation.z += dt * 6;
        shot.remaining -= distance;
        continue;
      }
      shot.mesh.dispose();
      this.active.splice(i, 1);
    }
  }
}
