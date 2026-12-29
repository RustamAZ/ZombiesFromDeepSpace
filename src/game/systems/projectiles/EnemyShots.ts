import { Color3, MeshBuilder, Ray, type Mesh, type Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { EnemyTarget } from '../../entities/enemies/Enemy';

export type ShotConfig = {speed:number; radius:number; range:number; color:string;
  createMesh?:(scene:Scene,radius:number)=>Mesh};
type Flight = {
  mesh: Mesh; target: EnemyTarget; ray: Ray; remaining: number; damage: number; config: ShotConfig;
};

/** Enemy shots keep their launch direction. They can miss moving targets and outlive the shooter. */
export class EnemyShots {
  private readonly templates=new Map<ShotConfig,Mesh>();
  private readonly active: Flight[]=[];
  private readonly materials=new Map<string,StandardMaterial>();
  constructor(private readonly scene:Scene) {}

  private blocked(ray:Ray,target:EnemyTarget) {
    return !!this.scene.pickWithRay(ray,m=>m.isPickable && m.checkCollisions && m.isEnabled() &&
      m!==target.shotCollider && !m.metadata?.voxelDebris,true)?.hit;
  }

  clear(origin:Vector3,target:EnemyTarget) {
    const delta=target.eyes.subtract(origin);
    const length=delta.length()-target.visibilityRadius;
    return length<=0 || !this.blocked(new Ray(origin,delta.normalize(),length),target);
  }

  launch(origin:Vector3,target:EnemyTarget,damage:number,config:ShotConfig) {
    let material=this.materials.get(config.color);
    if(!material){
      material=new StandardMaterial('enemy-shot',this.scene);
      material.emissiveColor=Color3.FromHexString(config.color).scale(.8);
      material.diffuseColor=Color3.FromHexString(config.color).scale(.5);
      this.materials.set(config.color,material);
    }
    let mesh:Mesh;
    if(config.createMesh){
      let template=this.templates.get(config);
      if(!template){
        template=config.createMesh(this.scene,config.radius);
        template.setEnabled(false);
        this.templates.set(config,template);
      }
      mesh=template.clone('enemy-shot');
      mesh.setEnabled(true);
    }else mesh=MeshBuilder.CreateIcoSphere('enemy-shot',{radius:config.radius,subdivisions:1,flat:true},this.scene);
    mesh.isPickable=false;
    mesh.material=material;
    mesh.position.copyFrom(origin);
    const ray=new Ray(mesh.position,target.eyes.subtract(origin).normalize());
    this.active.push({mesh,target,damage,config,ray,remaining:config.range});
  }

  update(dt:number) {
    for(let i=this.active.length-1;i>=0;i--){
      const shot=this.active[i];
      const {mesh,target,config,ray}=shot;
      const step=Math.min(shot.remaining,dt*config.speed);
      // Sweep the entire step, even on a slow frame. Stop the scenery ray at first contact.
      const offset=target.eyes.subtract(ray.origin);
      const along=Vector3.Dot(offset,ray.direction);
      const radius=target.visibilityRadius+config.radius;
      const chord=radius*radius-offset.lengthSquared()+along*along;
      const hit=target.isAlive && chord>=0 && along+Math.sqrt(chord)>=0 && along-Math.sqrt(chord)<=step;
      ray.length=hit ? Math.max(0,along-Math.sqrt(chord)) : step;
      if(ray.length===0 || !this.blocked(ray,target)){
        if(hit) target.takeDamage(shot.damage);
        else if(shot.remaining>step){
          ray.direction.scaleAndAddToRef(step,mesh.position);
          mesh.rotation.x+=dt*8;
          shot.remaining-=step;
          continue;
        }
      }
      mesh.dispose();
      this.active.splice(i,1);
    }
  }

  clearActive() {
    for(const shot of this.active)shot.mesh.dispose();
    this.active.length=0;
  }

  dispose() {
    this.clearActive();
    for(const material of this.materials.values())material.dispose();
    this.materials.clear();
    for(const template of this.templates.values())template.dispose();
    this.templates.clear();
  }
}
