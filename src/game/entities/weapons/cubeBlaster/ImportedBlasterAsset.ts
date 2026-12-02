import '@babylonjs/loaders/glTF';
import { AssetContainer, LoadAssetContainerAsync, type Node, type Scene } from '@babylonjs/core';
import { blasterVisualConfig } from './visualConfig';

export interface ImportedBlasterInstance {
  readonly roots: readonly Node[];
}

export class ImportedBlasterAsset {
  private instanceId = 0;

  private constructor(private readonly container: AssetContainer) {}

  static async load(scene: Scene): Promise<ImportedBlasterAsset | undefined> {
    try {
      return new ImportedBlasterAsset(await LoadAssetContainerAsync(blasterVisualConfig.assetUrl, scene));
    } catch (error) {
      console.warn(`Blaster asset could not be loaded: ${blasterVisualConfig.assetUrl}`, error);
      return undefined;
    }
  }

  instantiate(): ImportedBlasterInstance {
    const id = ++this.instanceId;
    const instance = this.container.instantiateModelsToScene(name => `blaster-${id}-${name}`, true);
    return { roots: instance.rootNodes };
  }

  dispose(): void { this.container.dispose(); }
}
