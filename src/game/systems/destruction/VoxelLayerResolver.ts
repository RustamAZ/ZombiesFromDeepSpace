import type { VoxelMaterialType } from './VoxelImpact';
import { layerProfiles, type VoxelLayerRule } from './materialConfig';

export class VoxelLayerResolver {
  getLayer(material: VoxelMaterialType, depth01: number): VoxelLayerRule {
    const clampedDepth = this.clamp(depth01, 0, 1);
    const layers = layerProfiles[material];

    return layers.find((layer, index) =>
      clampedDepth >= layer.minDepth01 &&
      (index === layers.length - 1 ? clampedDepth <= layer.maxDepth01 : clampedDepth < layer.maxDepth01)
    ) ?? layers[layers.length - 1];
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }
}
