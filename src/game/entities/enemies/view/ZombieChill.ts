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

  static prepare(meshes: readonly AbstractMesh[], elite=false) {
    for (const { material } of meshes) {
      if (material && !material.pluginManager?.getPlugin('ZombieChill')) new ZombieChill(material);
    }
    if (elite) this.setStage(meshes,0,true);
  }

  static setStage(meshes: readonly AbstractMesh[], stage: 0|1|2|3, elite=false) {
    // Ice takes precedence. Reuse the same uniform for warm gold when thawed.
    const tint=elite && !stage ? -1 : stage;
    for (const mesh of meshes) stages.set(mesh, tint);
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
        if (zombieChill < 0.0) {
          float luma = clamp(dot(${rgb}, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
          vec3 gold = mix(vec3(0.24, 0.085, 0.012), vec3(1.0, 0.65, 0.06), smoothstep(0.0, 0.58, luma));
          gold = mix(gold, vec3(1.0, 0.94, 0.55), smoothstep(0.58, 1.0, luma));
          ${rgb} = mix(${rgb}, gold, 0.49 * smoothstep(0.0, 0.22, luma));
        } else if (zombieChill > 0.0) {
          float tone = clamp(dot(${rgb}, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
          vec3 blue = mix(vec3(0.015, 0.16, 0.45), vec3(0.39, 0.85, 1.0), tone);
          vec3 ice = mix(vec3(0.08, 0.44, 0.77), vec3(0.86, 1.0, 1.0), tone);
          ${rgb} = zombieChill > 2.5 ? ice : mix(${rgb}, blue, zombieChill > 1.5 ? 0.95 : 0.62);
        }
      `
    };
  }
}
