import '@babylonjs/loaders/glTF';
import {
  AbstractMesh, type AnimationGroup, AssetContainer, LoadAssetContainerAsync, type Node, Scene, TransformNode, Vector3
} from '@babylonjs/core';
import { zombieConfig, zombieImportedVisualConfig } from './config';
import { parseVox, type ParsedVoxModel } from '../../voxel/VoxAsset';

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

  instantiate(scene:Scene):ImportedZombieVisual {
    const id=++this.instanceId;
    const instance=this.container.instantiateModelsToScene(name=>`zombie-${id}-${name}`,false);
    return new ImportedZombieVisual(scene,instance.rootNodes,instance.animationGroups,instance.skeletons);
  }

  dispose():void { this.container.dispose(); }
}

export class ImportedZombieVisual {
  private readonly root:TransformNode;
  private readonly content:TransformNode;
  private readonly meshes:AbstractMesh[];
  private readonly walk?:AnimationGroup;
  private animationRunning=false;
  private enabled=true;

  constructor(scene:Scene,roots:readonly Node[],private readonly animations:readonly AnimationGroup[],
    private readonly skeletons:readonly {dispose():void}[]) {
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
    this.alignToProceduralBounds();
    this.walk=animations.find(group=>group.name===zombieImportedVisualConfig.walkClip) ?? animations[0];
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
    if(!enabled)this.pauseWalk();
  }

  setPose(feet:Readonly<Vector3>,yaw:number,lean:number,animateWalk:boolean):void {
    this.root.position.copyFrom(feet);
    this.root.rotation.set(lean,yaw+zombieImportedVisualConfig.glbFacingYaw,0);
    if(animateWalk)this.playWalk(); else this.pauseWalk();
  }

  showStaticPose():void {
    this.pauseWalk();
    this.walk?.goToFrame(this.walk.from);
  }

  getHitMeshes():readonly AbstractMesh[] { return this.meshes; }

  dispose():void {
    for(const animation of this.animations) animation.dispose();
    for(const skeleton of this.skeletons) skeleton.dispose();
    this.root.dispose(false,false);
  }

  private alignToProceduralBounds():void {
    if(!this.meshes.length)return;
    const min=new Vector3(Number.POSITIVE_INFINITY,Number.POSITIVE_INFINITY,Number.POSITIVE_INFINITY);
    const max=new Vector3(Number.NEGATIVE_INFINITY,Number.NEGATIVE_INFINITY,Number.NEGATIVE_INFINITY);
    for(const mesh of this.meshes) {
      const bounds=mesh.getBoundingInfo().boundingBox;
      min.minimizeInPlace(bounds.minimumWorld);
      max.maximizeInPlace(bounds.maximumWorld);
    }
    const size=max.subtract(min);
    const expectedHeight=zombieConfig.height*zombieConfig.cell;
    const scale=size.y>0 ? expectedHeight/size.y : zombieConfig.cell;
    this.content.scaling.setAll(scale);
    const proceduralCenter=-zombieConfig.cell*0.5;
    this.content.position.set(
      -(min.x+max.x)*0.5*scale+proceduralCenter,
      -min.y*scale,
      -(min.z+max.z)*0.5*scale+proceduralCenter
    );
  }

  private playWalk():void {
    if(!this.walk || this.animationRunning)return;
    this.walk.start(true,1,this.walk.from,this.walk.to,false);
    this.animationRunning=true;
  }

  private pauseWalk():void {
    if(!this.walk || !this.animationRunning)return;
    this.walk.pause();
    this.animationRunning=false;
  }
}
