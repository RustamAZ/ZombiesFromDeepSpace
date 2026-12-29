import { observe } from '../../shared/combatProbe';
import { AbstractMesh, Color3, Mesh, MeshBuilder, Ray, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Projectile, ProjectileImpactContext } from '../../entities/projectiles/Projectile';
import { ProjectileEffects } from '../../entities/projectiles/ProjectileEffects';
import { BubbleVisual } from '../../entities/projectiles/variants/cubeProjectile/BubbleVisual';

type Flight = {
  mesh: Mesh;
  remaining: number;
  projectile: Projectile;
};

export class ProjectileSystem {
  private readonly active: Flight[] = [];
  private readonly material: StandardMaterial;
  private readonly effects: ProjectileEffects;
  private bubbles?: BubbleVisual;

  private get soap() { return this.bubbles ??= new BubbleVisual(this.scene); }
  private readonly impactContext: ProjectileImpactContext;

  constructor(private readonly scene: Scene, world: Omit<ProjectileImpactContext,'burst'>,
    private readonly onImpact:(point:Vector3)=>void = () => {},
    private readonly isEnemyHitMesh:(mesh:AbstractMesh)=>boolean = () => false) {
    this.material = new StandardMaterial('charge', scene);
    this.material.emissiveColor = Color3.FromHexString('#FFDB47');
    this.effects = new ProjectileEffects(scene, this.material);
    this.impactContext = { ...world, burst: (point,effect) => this.effects.burst(point,effect) };
  }

  firstHit(ray: Ray) {
    // Babylon can visit triangles beyond the end of a short flight step. Reject
    // those meshes in world space before transforming the ray into each mesh.
    const pick = (segment:Ray, group:'all'|'solid'|'skin') => {
      const {origin:o,direction:d,length}=segment;
      const x=o.x+d.x*length, y=o.y+d.y*length, z=o.z+d.z*length;
      const pad=0.001;
      const x0=Math.min(o.x,x)-pad, x1=Math.max(o.x,x)+pad;
      const y0=Math.min(o.y,y)-pad, y1=Math.max(o.y,y)+pad;
      const z0=Math.min(o.z,z)-pad, z1=Math.max(o.z,z)+pad;
      const hit=this.scene.pickWithRay(segment,mesh=>{
        if(!mesh.isPickable || !mesh.isEnabled())return false;
        if(mesh.checkCollisions){
          if(group==='skin')return false;
        }else if(group==='solid' || !this.isEnemyHitMesh(mesh))return false;
        if(mesh.hasThinInstances)return true;
        mesh.computeWorldMatrix();
        const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
        return min.x<=x1 && max.x>=x0 && min.y<=y1 && max.y>=y0 && min.z<=z1 && max.z>=z0;
      });
      return hit?.hit && hit.distance<=length ? hit : null;
    };
    if(ray.length<=4)return pick(ray,'all');
    // On long sight lines cap the detailed skin test at the first solid obstacle.
    const solid=pick(ray,'solid');
    const actor=pick(solid ? new Ray(ray.origin,ray.direction,solid.distance) : ray,'skin');
    return actor && (!solid || actor.distance<solid.distance) ? actor : solid;
  }

  impactAlong(ray: Ray, projectile: Projectile): boolean {
    const hit = this.firstHit(ray);
    if (!hit?.pickedMesh || !hit.pickedPoint) return false;
    const normal = hit.getNormal(true, false) ?? ray.direction.negate();
    if (Vector3.Dot(normal, ray.direction) > 0) normal.negateInPlace();
    observe?.({kind:'impact',projectile,source:projectile.source});
    projectile.onImpact({mesh:hit.pickedMesh,point:hit.pickedPoint,direction:ray.direction,normal}, this.impactContext);
    observe?.({kind:'impactEnd'});
    if (projectile.config.visual === 'bubble') this.soap.pop(hit.pickedPoint, normal);
    this.onImpact(hit.pickedPoint);
    return true;
  }

  launch(origin: Vector3, projectile: Projectile): void {
    const bubble = projectile.config.visual === 'bubble';
    const mesh = bubble
      ? this.soap.launch(origin, projectile.direction, projectile.config.cubeSize)
      : MeshBuilder.CreateBox('cube-charge', { size: projectile.config.cubeSize }, this.scene);
    mesh.position.copyFrom(origin);
    if (!bubble) mesh.material = this.material;
    mesh.isPickable = false;
    observe?.({kind:'launch',projectile,source:projectile.source});
    this.active.push({ mesh, remaining: projectile.config.range, projectile });
  }

  update(dt: number): void {
    this.effects.update(dt);
    this.bubbles?.update(dt);
    for (let i = this.active.length - 1; i >= 0; i--) {
      const shot = this.active[i];
      const { projectile } = shot;
      const distance = Math.min(shot.remaining, projectile.config.speedUnitsPerSecond * dt);
      const ray = new Ray(shot.mesh.position, projectile.direction, distance);
      if (!this.impactAlong(ray, projectile) && shot.remaining > distance) {
        shot.mesh.position.addInPlace(projectile.direction.scale(distance));
        if (projectile.config.visual !== 'bubble') shot.mesh.rotation.z += dt * 6;
        shot.remaining -= distance;
        continue;
      }
      shot.mesh.dispose();
      this.active.splice(i, 1);
    }
  }

  dispose(): void {
    for (const shot of this.active) shot.mesh.dispose();
    this.active.length = 0;
    this.bubbles?.dispose();
    this.material.dispose();
  }
}
