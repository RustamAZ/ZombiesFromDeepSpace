import { GLTFLoaderAnimationStartMode } from '@babylonjs/loaders/glTF';
import { repairGeometry } from './TurretRepairPreview';
import {
  type AnimationGroup, AssetContainer, LoadAssetContainerAsync, type Node, type Scene, type Skeleton
} from '@babylonjs/core';

export interface ImportedTurretInstance {
  readonly roots: readonly Node[];
  readonly animations: readonly AnimationGroup[];
  readonly skeletons: readonly Skeleton[];
  readonly prefix: string;
  repairModel():ReturnType<typeof repairGeometry>;
}

export class ImportedTurretAsset {
  private nextId=0;
  private repairData?:ReturnType<typeof repairGeometry>;
  private constructor(private readonly container:AssetContainer) {}

  static async load(scene:Scene):Promise<ImportedTurretAsset> {
    // Keep the template at rest. Only placed turrets should play the assembly clip.
    const container=await LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/Automatic_Turret_Mk1.glb`,scene,{
      pluginOptions:{gltf:{animationStartMode:GLTFLoaderAnimationStartMode.NONE}}
    });
    return new ImportedTurretAsset(container);
  }

  instantiate():ImportedTurretInstance {
    const prefix=`automatic-turret-${++this.nextId}-`;
    // Clone materials explicitly in CubeTurretVisual. Babylon shares the
    // submaterials of cloned MultiMaterials, which would link every turret's
    // indicator power and damage state otherwise.
    const instance=this.container.instantiateModelsToScene(name=>`${prefix}${name}`,false);
    return {roots:instance.rootNodes,animations:instance.animationGroups,
      skeletons:instance.skeletons,prefix,repairModel:()=>this.repairData??=repairGeometry(this.container)};
  }

  dispose():void {
    this.container.dispose();
  }
}
