import '@babylonjs/loaders/glTF';
import { AssetContainer, LoadAssetContainerAsync, type Node, type Scene } from '@babylonjs/core';
import { hammerVisualConfig } from './visualConfig';

export interface ImportedHammerInstance {
  readonly roots: readonly Node[];
}

export class ImportedHammerAsset {
  private instanceId = 0;

  private constructor(private readonly container: AssetContainer) {}

  static async load(scene: Scene): Promise<ImportedHammerAsset | undefined> {
    try {
      return new ImportedHammerAsset(await LoadAssetContainerAsync(hammerVisualConfig.assetUrl, scene));
    } catch (error) {
      console.warn(`Hammer asset could not be loaded: ${hammerVisualConfig.assetUrl}`, error);
      return undefined;
    }
  }

  instantiate(): ImportedHammerInstance {
    const id = ++this.instanceId;
    const instance = this.container.instantiateModelsToScene(name => `hammer-${id}-${name}`, true);
    return { roots: instance.rootNodes };
  }

  dispose(): void { this.container.dispose(); }
}
