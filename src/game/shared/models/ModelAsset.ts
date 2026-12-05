import '@babylonjs/loaders/glTF';
import { LoadAssetContainerAsync, type AssetContainer, type AnimationGroup, type Node, type Scene, type Skeleton } from '@babylonjs/core';

export interface ModelInstance {
  readonly roots: readonly Node[];
  readonly animations: readonly AnimationGroup[];
  readonly skeletons: readonly Skeleton[];
}

export class ModelAsset {
  private nextId = 0;

  private constructor(private readonly container: AssetContainer, private readonly prefix: string) {}

  static async load(scene: Scene, url: string, prefix: string): Promise<ModelAsset | undefined> {
    try {
      return new ModelAsset(await LoadAssetContainerAsync(url, scene), prefix);
    } catch (error) {
      console.warn(`Could not load ${url}`, error);
      return undefined;
    }
  }

  instantiate(): ModelInstance {
    const id = ++this.nextId;
    const instance = this.container.instantiateModelsToScene(name => `${this.prefix}-${id}-${name}`, true);
    return {roots: instance.rootNodes, animations: instance.animationGroups, skeletons: instance.skeletons};
  }

  dispose(): void { this.container.dispose(); }
}
