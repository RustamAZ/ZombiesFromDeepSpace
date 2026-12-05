import { GlowLayer, PBRMaterial, StandardMaterial, type AbstractMesh, type Material, type Mesh, type Scene, type Vector3 } from '@babylonjs/core';
import { graphicsSettings } from '../../data/settings/GraphicsSettings';

/** One depth-tested glow mask for the scene's lamps and animated indicators. */
export class SceneGlow {
  private static readonly scenes = new WeakMap<Scene, SceneGlow>();
  private readonly materials = new WeakMap<Material, number>();
  private readonly fixtures = new Set<Mesh>();
  occludedMeshes?: (eye: Vector3) => ReadonlySet<AbstractMesh>;
  indicatorsVisible = false;

  static forScene(scene: Scene): SceneGlow {
    let glow = this.scenes.get(scene);
    if (!glow) {
      glow = new SceneGlow(scene);
      this.scenes.set(scene, glow);
    }
    return glow;
  }

  private constructor(scene: Scene) {
    let layer: GlowLayer | undefined;
    const unsubscribe = graphicsSettings.subscribe(simplified => {
      if (simplified) {
        layer?.dispose();
        layer = undefined;
      } else {
        layer = this.createLayer(scene);
      }
    });
    scene.onDisposeObservable.addOnce(unsubscribe);
  }

  private createLayer(scene: Scene): GlowLayer {
    const layer = new GlowLayer('scene-lamp-glow', scene, { blurKernelSize: 24 });
    layer.isEnabled = false;
    const visibleMeshes: AbstractMesh[] = [];
    layer.mainTexture.forceLayerMaskCheck = true;
    layer.mainTexture.getCustomRenderList = (_, meshes, length) => {
      if (!meshes || !scene.activeCamera) return null;
      const hidden = this.occludedMeshes?.(scene.activeCamera.globalPosition);
      if (!hidden?.size) return null;
      visibleMeshes.length = 0;
      for (let i = 0; i < length; ++i) if (!hidden.has(meshes[i])) visibleMeshes.push(meshes[i]);
      return visibleMeshes;
    };
    layer.customEmissiveColorSelector = (_mesh, _subMesh, material, result) => {
      const strength = this.materials.get(material);
      if (strength === undefined || !(material instanceof StandardMaterial || material instanceof PBRMaterial)) {
        result.set(0, 0, 0, 1);
        return;
      }
      const power = material instanceof PBRMaterial ? material.emissiveIntensity : 1;
      const { r, g, b } = material.emissiveColor;
      result.set(Math.min(1, r * power) * strength, Math.min(1, g * power) * strength, Math.min(1, b * power) * strength, 1);
    };
    const observer = scene.onBeforeCameraRenderObservable.add(camera => {
      let visible = this.indicatorsVisible;
      if (!visible) for (const mesh of this.fixtures) {
        if (mesh.isEnabled() && mesh.isVisible && camera.isInFrustum(mesh)) { visible = true; break; }
      }
      layer.isEnabled = visible;
    });
    layer.onDisposeObservable.addOnce(() => scene.onBeforeCameraRenderObservable.remove(observer));
    return layer;
  }

  addIndicator(material: Material): void { this.materials.set(material, 0.35); }

  addFixture(mesh: Mesh): void {
    if (!mesh.material) return;
    this.materials.set(mesh.material, 0.7);
    this.fixtures.add(mesh);
    mesh.onDisposeObservable.addOnce(() => { this.fixtures.delete(mesh); });
  }
}
