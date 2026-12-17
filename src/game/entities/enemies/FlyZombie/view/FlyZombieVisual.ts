import {
  type AbstractMesh, type AnimationGroup, type AssetContainer, type InstantiatedEntries,
  LoadAssetContainerAsync, Mesh, type Scene, TransformNode, Vector3
} from '@babylonjs/core';
import { parseVox, type ParsedVoxModel } from '../../../../systems/destruction/VoxAsset';
import { VoxelModel } from '../../../../systems/destruction/VoxelModel';
import type { VoxelDebrisController } from '../../../../systems/destruction/VoxelDebrisController';
import { ImportedZombieDamageVisual, type ZombieCell } from '../../view/ImportedZombieDamageVisual';
import { flyZombieConfig as cfg, type FlyZombieConfig } from '../config';
import { bone, eyeAt, lidAt } from './anatomy';

export class FlyZombieAsset {
  private id=0;
  private constructor(private readonly container:AssetContainer, readonly voxels:ParsedVoxModel) {}

  static async load(scene:Scene) {
    const [container,voxels]=await Promise.all([
      LoadAssetContainerAsync(cfg.modelUrl+'.glb',scene),
      fetch(cfg.modelUrl+'.vox').then(async response=>{
        if(!response.ok)throw Error('FlyZombie VOX: '+response.status);
        return parseVox(await response.arrayBuffer());
      })
    ]);
    // The preview bead in Spit is replaced by a live projectile.
    voxels.voxels=voxels.voxels.filter(({x,y,z})=>bone({x,y:z,z:y})!=='Spit');
    return new FlyZombieAsset(container,voxels);
  }

  instantiate(scene:Scene, cell:number) {
    const prefix='fly-'+(++this.id)+'-';
    const instance=this.container.instantiateModelsToScene(n=>prefix+n,false);
    return new FlyZombieVisual(scene,instance,this.voxels,cell);
  }

  dispose(){this.container.dispose();}
}

/** Build only one part of a spawn per preparation tick. */
export class FlyZombieSpawnModels {
  private model?:VoxelModel;
  private visual?:FlyZombieVisual;
  constructor(private readonly scene:Scene,private readonly debris:VoxelDebrisController,
    private readonly asset:FlyZombieAsset,readonly config:FlyZombieConfig=cfg) {}
  get ready(){return !!this.visual;}
  prepareNext(){
    if(!this.model){
      this.model=VoxelModel.forSkinnedShell(this.scene,this.asset.voxels,this.debris,this.config.cell,this.config.chipSize);
    }else if(!this.visual)this.visual=this.asset.instantiate(this.scene,this.config.cell);
  }
  finish(){
    while(!this.ready)this.prepareNext();
    return {model:this.model!,visual:this.visual!};
  }
  dispose(){this.visual?.dispose();this.model?.disposeAll();}
}

type Clip='Fly'|'Idle'|'Spit'|'Death';

class FlyZombieVisual {
  private readonly root:TransformNode;
  private readonly shell:ImportedZombieDamageVisual;
  private readonly head:TransformNode;
  private readonly original:AbstractMesh[];
  readonly meshes:AbstractMesh[];
  private current?:AnimationGroup;
  private readonly clips=new Map<Clip,AnimationGroup>();
  private readonly phase=Math.random()*2;

  constructor(scene:Scene,private readonly instance:InstantiatedEntries,data:ParsedVoxModel,cell:number){
    this.root=new TransformNode('fly-zombie',scene);
    this.root.setEnabled(false);
    const content=new TransformNode('fly-rig',scene);
    content.parent=this.root;
    content.scaling.setAll(cell);
    // Babylon converts the right-handed GLB to the game's left-handed world by flipping X.
    content.position.set(data.size.x*.5*cell,0,data.size.y*.5*cell);
    for(const node of instance.rootNodes)node.parent=content;
    this.original=content.getChildMeshes().filter(mesh=>{
      mesh.isPickable=mesh.checkCollisions=false;
      if(mesh.name.endsWith('-slime')){mesh.setEnabled(false);return false;}
      return !!mesh.skeleton;
    });
    const skeleton=instance.skeletons[0];
    this.head=skeleton.bones.find(b=>b.name.endsWith('Head'))!.getTransformNode()!;
    this.shell=new ImportedZombieDamageVisual(scene,skeleton,data.palette,bone);
    const skin=this.original[0];
    this.shell.mesh.parent=skin.parent;
    if(skin instanceof Mesh){
      this.shell.mesh.sideOrientation=skin.sideOrientation;
      // The arms, jaw and eyelids share a palette and the same bind space.
      this.shell.compactGeometry(data).applyToMesh(skin);
      for(const extra of this.original.splice(1))extra.dispose();
    }
    this.meshes=[...this.original,this.shell.mesh];
    for(const clip of instance.animationGroups){
      clip.stop();
      this.clips.set(clip.name.split('-').at(-1) as Clip,clip);
    }
  }

  rebuild(cells:ZombieCell[]){
    // Eyelids and pupils move independently. Remove them with the surface they sit on.
    const whites=new Set<number>();
    const pupils=new Map<string,number>();
    for(const cell of cells){
      if(cell.z!==1 || !lidAt(cell.x,cell.y))continue;
      whites.add(cell.y*64+cell.x);
      const pupil=eyeAt(cell);
      if(pupil)pupils.set(pupil,(pupils.get(pupil) ?? 0)+1);
    }
    this.shell.rebuild(cells.filter(cell=>{
      if(cell.z===2 && lidAt(cell.x,cell.y))return whites.has(cell.y*64+cell.x);
      const pupil=cell.z===0 && eyeAt(cell);
      return !pupil || pupils.get(pupil)===9;
    }));
    this.shell.mesh.setEnabled(true);
    for(const mesh of this.original)mesh.setEnabled(false);
  }

  pose(base:Vector3,yaw:number,clip:Clip,time:number,visible:boolean){
    this.root.position.copyFrom(base);
    this.root.rotation.y=yaw;
    // Room and frustum culling handle drawing. A skipped pose must not hide a head
    // through a newly opened breach while the next visibility probe is pending.
    if(!this.root.isEnabled())this.root.setEnabled(true);
    if(!visible)return;
    const group=this.clips.get(clip)!;
    if(group!==this.current){
      this.current?.stop();
      this.current=group;
      group.start(false);
      group.pause();
    }
    // Sample simulation time so thawing and re-entering the frustum resume the correct pose.
    const duration=group.to-group.from;
    const fps=group.targetedAnimations[0].animation.framePerSecond;
    const frame=clip==='Fly'||clip==='Idle' ? ((time+this.phase)*fps)%duration : Math.min(duration,time*fps);
    group.goToFrame(group.from+frame);
    this.head.computeWorldMatrix(true);
    return this.head.getAbsolutePosition();
  }

  dispose(){
    this.shell.dispose();
    this.instance.dispose();
    this.root.dispose();
  }
}
