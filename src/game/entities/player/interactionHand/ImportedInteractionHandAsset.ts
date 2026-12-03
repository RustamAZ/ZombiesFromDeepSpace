import '@babylonjs/loaders/glTF';
import { AssetContainer, LoadAssetContainerAsync, type Node, type Scene } from '@babylonjs/core';
import { interactionHandConfig } from './config';

export interface ImportedInteractionHandInstance {
  readonly roots: readonly Node[];
}

export class ImportedInteractionHandAsset {
  private instanceId = 0;

  private constructor(private readonly container: AssetContainer) {}

  static async load(scene: Scene, assetUrl: string = interactionHandConfig.assetUrl): Promise<ImportedInteractionHandAsset | undefined> {
    try {
      return new ImportedInteractionHandAsset(
        await LoadAssetContainerAsync(assetUrl, scene)
      );
    } catch (error) {
      console.warn(`Interaction hand could not be loaded: ${assetUrl}`, error);
      return undefined;
    }
  }

  instantiate(): ImportedInteractionHandInstance {
    const id = ++this.instanceId;
    const instance = this.container.instantiateModelsToScene(name => `interaction-hand-${id}-${name}`, true);
    return { roots: instance.rootNodes };
  }

  dispose(): void { this.container.dispose(); }
}
