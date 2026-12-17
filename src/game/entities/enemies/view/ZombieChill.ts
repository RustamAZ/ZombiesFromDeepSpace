import {
  type AbstractEngine, type AbstractMesh, type Material, MaterialPluginBase, PBRMaterial,
  type Scene, type SubMesh, type UniformBuffer
} from '@babylonjs/core';

// The intact GLB shares one material across the whole crowd. Bind the stage
// per mesh so two adjacent zombies can freeze and thaw independently.
const stages = new WeakMap<AbstractMesh, number>();

export class ZombieChill extends MaterialPluginBase {
  private constructor(material: Material) {
    super(material, 'ZombieChill', 200);
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  static prepare(meshes: readonly AbstractMesh[]) {
    for (const { material } of meshes) {
      if (material && !material.pluginManager?.getPlugin('ZombieChill')) new ZombieChill(material);
    }
  }

  static setStage(meshes: readonly AbstractMesh[], stage: 0|1|2|3) {
    for (const mesh of meshes) stages.set(mesh, stage);
  }

  override getClassName() { return 'ZombieChill'; }

  override getUniforms() {
    return { externalUniforms: ['zombieChill'] };
  }

  override hardBindForSubMesh(_buffer: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh) {
    const mesh=subMesh.getMesh();
    subMesh.effect?.setFloat('zombieChill', stages.get(mesh._masterMesh ?? mesh) ?? 0);
  }

  override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    // Both the original PBR skin and the rebuilt voxel shell use the same
    // brightness ramp, preserving the eyes, clothing and shading in the ice.
    const rgb = this._material instanceof PBRMaterial ? 'finalColor.rgb' : 'color.rgb';
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'uniform float zombieChill;',
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        if (zombieChill > 0.0) {
          float tone = clamp(dot(${rgb}, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
          vec3 blue = mix(vec3(0.015, 0.16, 0.45), vec3(0.39, 0.85, 1.0), tone);
          vec3 ice = mix(vec3(0.08, 0.44, 0.77), vec3(0.86, 1.0, 1.0), tone);
          ${rgb} = zombieChill > 2.5 ? ice : mix(${rgb}, blue, zombieChill > 1.5 ? 0.95 : 0.62);
        }
      `
    };
  }
}
