import '@babylonjs/loaders/glTF';
import {
  type AnimationGroup, AssetContainer, LoadAssetContainerAsync, type Node, type Scene, type Skeleton
} from '@babylonjs/core';
import { vacuumVisualConfig } from './config';

export interface ImportedVacuumInstance {
  readonly roots: readonly Node[];
  readonly animations: readonly AnimationGroup[];
  readonly skeletons: readonly Skeleton[];
}

export class ImportedVacuumAsset {
  private instanceId=0;
  private constructor(private readonly container:AssetContainer) {}

  static async load(scene:Scene):Promise<ImportedVacuumAsset|undefined> {
    try {
      return new ImportedVacuumAsset(await LoadAssetContainerAsync(vacuumVisualConfig.assetUrl,scene));
    } catch(error) {
      console.warn(`Vacuum asset could not be loaded: ${vacuumVisualConfig.assetUrl}`,error);
      return undefined;
    }
  }

  instantiate():ImportedVacuumInstance {
    const id=++this.instanceId;
    const instance=this.container.instantiateModelsToScene(name=>`vacuum-${id}-${name}`,true);
    return {roots:instance.rootNodes,animations:instance.animationGroups,skeletons:instance.skeletons};
  }

  dispose():void { this.container.dispose(); }
}
