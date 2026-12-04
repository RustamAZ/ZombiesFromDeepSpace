import '@babylonjs/loaders/glTF';
import {
  type AnimationGroup, AssetContainer, GlowLayer, LoadAssetContainerAsync,
  Mesh, PBRMaterial, StandardMaterial, type Node, type Scene, type Skeleton
} from '@babylonjs/core';

export interface ImportedTurretInstance {
  readonly roots: readonly Node[];
  readonly animations: readonly AnimationGroup[];
  readonly skeletons: readonly Skeleton[];
  readonly prefix: string;
}

export class ImportedTurretAsset {
  private nextId=0;
  private readonly glow:GlowLayer;
  private readonly turretMeshes=new Set<Mesh>();

  private constructor(private readonly container:AssetContainer,scene:Scene) {
    this.glow=new GlowLayer('automatic-turret-glow',scene,{blurKernelSize:16});
    this.glow.intensity=0.35;
    // Render the whole scene into the glow mask so walls and doors occlude
    // turret indicators. Only turret emission contributes color to that mask.
    this.glow.customEmissiveColorSelector=(mesh,_subMesh,material,result)=>{
      if(!this.turretMeshes.has(mesh) ||
        !material.name.includes('Emissive Orange #F99C0C')) {
        result.set(0,0,0,1);
        return;
      }
      if(material instanceof PBRMaterial || material instanceof StandardMaterial) {
        const color=material.emissiveColor;
        const intensity=material instanceof PBRMaterial ? material.emissiveIntensity : 1;
        result.set(color.r*intensity,color.g*intensity,color.b*intensity,1);
      } else result.set(0,0,0,1);
    };
  }

  static async load(scene:Scene):Promise<ImportedTurretAsset> {
    const container=await LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/Automatic_Turret_Mk1.glb`,scene);
    return new ImportedTurretAsset(container,scene);
  }

  instantiate():ImportedTurretInstance {
    const prefix=`automatic-turret-${++this.nextId}-`;
    // Clone materials explicitly in CubeTurretVisual. Babylon shares the
    // submaterials of cloned MultiMaterials, which would link every turret's
    // indicator power and damage state otherwise.
    const instance=this.container.instantiateModelsToScene(name=>`${prefix}${name}`,false);
    return {roots:instance.rootNodes,animations:instance.animationGroups,
      skeletons:instance.skeletons,prefix};
  }

  includeInGlow(mesh:Mesh):void { this.turretMeshes.add(mesh); }
  removeFromGlow(mesh:Mesh):void { this.turretMeshes.delete(mesh); }
  setGlowEnabled(enabled:boolean):void {
    if(this.glow.isEnabled!==enabled)this.glow.isEnabled=enabled;
  }

  dispose():void {
    this.glow.dispose();
    this.container.dispose();
  }
}
