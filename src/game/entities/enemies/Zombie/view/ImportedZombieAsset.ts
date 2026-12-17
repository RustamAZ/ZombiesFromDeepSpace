import '@babylonjs/loaders/glTF';
import {
  AbstractMesh, type AnimationGroup, AssetContainer, LoadAssetContainerAsync, Mesh, type Node, Scene, Skeleton, TransformNode, Vector3
} from '@babylonjs/core';
import { type VoxelZombieConfig, zombieImportedVisualConfig } from '../config';
import { parseVox, type ParsedVoxModel } from '../../../../systems/destruction/VoxAsset';
import { ImportedZombieDamageVisual, type ZombieCell } from '../../view/ImportedZombieDamageVisual';

export type ImportedZombieAnimationState='idle'|'run'|'attack'|'death';

export class ImportedZombieAsset {
  private instanceId=0;

  private constructor(private readonly container:AssetContainer,readonly voxels:ParsedVoxModel) {}

  static async load(scene:Scene):Promise<ImportedZombieAsset|undefined> {
    try {
      const [container,response]=await Promise.all([
        LoadAssetContainerAsync(zombieImportedVisualConfig.assetUrl,scene),
        fetch(zombieImportedVisualConfig.voxUrl)
      ]);
      if(!response.ok)throw new Error(`VOX request failed: ${response.status}`);
      return new ImportedZombieAsset(container,parseVox(await response.arrayBuffer()));
    } catch(error) {
      console.warn(`Zombie experiment asset could not be loaded: ${zombieImportedVisualConfig.assetUrl}`,error);
      return undefined;
    }
  }

  instantiate(scene:Scene, config: VoxelZombieConfig):ImportedZombieVisual {
    const id=++this.instanceId;
    const instance=this.container.instantiateModelsToScene(name=>`zombie-${id}-${name}`,false);
    return new ImportedZombieVisual(scene,instance.rootNodes,instance.animationGroups,instance.skeletons,this.voxels,config);
  }

  dispose():void { this.container.dispose(); }
}

export class ImportedZombieVisual {
  get supportsSkinnedDamage():boolean { return !!this.damagedVisual; }
  private readonly root:TransformNode;
  private readonly content:TransformNode;
  private readonly meshes:AbstractMesh[];
  private readonly clips:Partial<Record<ImportedZombieAnimationState,AnimationGroup>>={};
  private readonly damagedVisual?:ImportedZombieDamageVisual;
  private activeState?:ImportedZombieAnimationState;
  private damaged=false;
  private enabled=true;

  constructor(scene:Scene,roots:readonly Node[],private readonly animations:readonly AnimationGroup[],
    private readonly skeletons:readonly Skeleton[],voxels:ParsedVoxModel, config: VoxelZombieConfig) {
    this.root=new TransformNode('imported-zombie-root',scene);
    this.content=new TransformNode('imported-zombie-content',scene);
    this.content.parent=this.root;
    for(const node of roots) node.parent=this.content;
    this.meshes=roots.flatMap(node=>node.getChildMeshes(false));
    for(const node of roots) if(node instanceof AbstractMesh) this.meshes.push(node);
    this.meshes=[...new Set(this.meshes)];
    for(const mesh of this.meshes) {
      mesh.isPickable=false;
      mesh.checkCollisions=false;
      mesh.computeWorldMatrix(true);
    }
    this.alignToProceduralBounds(config);
    for(const [state,name] of Object.entries({idle:'Idle',run:zombieImportedVisualConfig.walkClip,
      attack:'Attack',death:'Death'}) as [ImportedZombieAnimationState,string][]) {
      this.clips[state]=animations.find(group=>group.name===name || group.name.endsWith(`-${name}`));
    }
    if(skeletons[0]) {
      this.damagedVisual=new ImportedZombieDamageVisual(scene,skeletons[0],voxels.palette);
      // The glTF loader puts its handedness conversion on the imported mesh's
      // parent. The replacement shell must use that same coordinate space.
      const skinnedMesh=this.meshes.find(mesh=>mesh.skeleton===skeletons[0]);
      this.damagedVisual.mesh.parent=skinnedMesh?.parent ?? this.content;
      if(skinnedMesh instanceof Mesh)this.damagedVisual.mesh.sideOrientation=skinnedMesh.sideOrientation;
    }
    for(const animation of animations) {
      animation.stop();
      animation.goToFrame(animation.from);
    }
    this.setEnabled(false);
  }

  setEnabled(enabled:boolean):void {
    if(this.enabled===enabled)return;
    this.enabled=enabled;
    this.root.setEnabled(enabled);
    // The intact GLB is the projectile surface until the first hit reveals the VOX shell.
    for(const mesh of this.meshes)mesh.isPickable=enabled && !this.damaged;
    if(this.damagedVisual)this.damagedVisual.mesh.isPickable=enabled && this.damaged;
    if(!enabled)this.stopAnimations();
  }

  setPose(feet:Readonly<Vector3>,yaw:number,lean:number,
    state:ImportedZombieAnimationState,animated:boolean,staticPose=false):void {
    if(!this.root.position.equals(feet))this.root.position.copyFrom(feet);
    const facing=yaw+zombieImportedVisualConfig.glbFacingYaw;
    if(this.root.rotation.x!==lean || this.root.rotation.y!==facing)
      this.root.rotation.set(lean,facing,0);
    if(animated && this.enabled)this.playState(state);
    else if(staticPose && this.enabled) {
      if(this.activeState!=='idle')this.showStaticPose();
    }
    else this.stopAnimations();
  }

  showStaticPose():void {
    this.stopAnimations();
    const idle=this.clips.idle;
    if(!idle)return;
    idle.start(false,1,idle.from,idle.to,false);
    idle.goToFrame(idle.from);
    idle.pause();
    this.activeState='idle';
  }

  restartAttack():void {
    if(this.activeState!=='attack')return;
    const clip=this.clips.attack;
    if(!clip)return;
    clip.stop();
    clip.start(false,this.clipSpeed('attack'),clip.from,clip.to,false);
  }

  finishDeathPose():void {
    const clip=this.clips.death;
    if(!clip)return;
    if(this.activeState!=='death') {
      this.stopAnimations();
      clip.start(false,1,clip.from,clip.to,false);
      this.activeState='death';
    }
    clip.goToFrame(clip.to);
    clip.pause();
  }

  setDamaged(damaged:boolean):void {
    if(this.damaged===damaged)return;
    this.damaged=damaged;
    for(const mesh of this.meshes) {
      mesh.isVisible=!damaged;
      mesh.isPickable=this.enabled && !damaged;
    }
    this.damagedVisual?.mesh.setEnabled(damaged);
    if(this.damagedVisual)this.damagedVisual.mesh.isPickable=this.enabled && damaged;
  }

  rebuildDamagedShell(cells:readonly ZombieCell[]):void {
    this.damagedVisual?.rebuild(cells);
  }

  /** Sample the rig only when a hit needs voxel-space damage coordinates. */
  getSegmentPitches():Record<'body'|'head'|'armL'|'armR'|'legL'|'legR',number> {
    const bones=this.skeletons[0]?.bones ?? [];
    const pitch=(name:string):number=>{
      const bone=bones.find(item=>item.name===name || item.name.endsWith(`-${name}`));
      // glTF clips animate linked transform nodes, which Babylon then copies to bones.
      // Bone.rotationQuaternion alone can still hold the bind pose at impact time.
      const node=bone?.getTransformNode();
      return (node?.rotationQuaternion ?? bone?.rotationQuaternion)?.toEulerAngles().x ?? 0;
    };
    return {body:pitch('Body'),head:pitch('Head'),armL:pitch('Arm_L'),
      armR:pitch('Arm_R'),legL:pitch('Leg_L'),legR:pitch('Leg_R')};
  }

  getHitMeshes():readonly AbstractMesh[] {
    return this.damagedVisual ? [...this.meshes,this.damagedVisual.mesh] : this.meshes;
  }

  dispose():void {
    for(const animation of this.animations) animation.dispose();
    this.damagedVisual?.dispose();
    for(const skeleton of this.skeletons) skeleton.dispose();
    this.root.dispose(false,false);
  }

  private alignToProceduralBounds(config: VoxelZombieConfig):void {
    if(!this.meshes.length)return;
    const min=new Vector3(Number.POSITIVE_INFINITY,Number.POSITIVE_INFINITY,Number.POSITIVE_INFINITY);
    const max=new Vector3(Number.NEGATIVE_INFINITY,Number.NEGATIVE_INFINITY,Number.NEGATIVE_INFINITY);
    for(const mesh of this.meshes) {
      const bounds=mesh.getBoundingInfo().boundingBox;
      min.minimizeInPlace(bounds.minimumWorld);
      max.maximizeInPlace(bounds.maximumWorld);
    }
    const size=max.subtract(min);
    const expectedHeight=config.height*config.cell;
    const scale=size.y>0 ? expectedHeight/size.y : config.cell;
    this.content.scaling.setAll(scale);
    const proceduralCenter=-config.cell*0.5;
    this.content.position.set(
      -(min.x+max.x)*0.5*scale+proceduralCenter,
      -min.y*scale,
      -(min.z+max.z)*0.5*scale+proceduralCenter
    );
  }

  private motionSpeed=1;
  setMotionSpeed(speed:number) {
    this.motionSpeed=speed;
    if (!this.activeState) return;
    const clip=this.clips[this.activeState];
    if (clip) clip.speedRatio=this.clipSpeed(this.activeState);
  }

  private clipSpeed(state:ImportedZombieAnimationState) {
    if (state==='death') return 1;
    return state==='run' || this.motionSpeed===0 ? this.motionSpeed : 1;
  }

  private playState(state:ImportedZombieAnimationState):void {
    if(this.activeState===state)return;
    this.stopAnimations();
    const clip=this.clips[state];
    if(!clip)return;
    clip.start(state==='idle'||state==='run',this.clipSpeed(state),clip.from,clip.to,false);
    this.activeState=state;
  }

  private stopAnimations():void {
    if(!this.activeState)return;
    this.clips[this.activeState]?.stop();
    // A clip may leave a bone unkeyed (for example the legs in Idle). Reset the
    // old clip's pose before the next clip starts so it cannot freeze mid-stride.
    for(const skeleton of this.skeletons)skeleton.returnToRest();
    this.activeState=undefined;
  }
}
