import { ShaderMaterial, Vector2, Vector4, type Mesh, type Scene, type StandardMaterial } from '@babylonjs/core';
import type { SolidParticle, SolidParticleVertex } from '@babylonjs/core/Particles/solidParticle';

/** Origin and signed extent in a baked atlas, in the original cell's X/Y plane. */
export interface CellFinish { front: Vector4; back: Vector4 }
export interface VoxelSurface {
  material: StandardMaterial;
  /** Horizontal spacing of core swatches for front/back, top, bottom, right and left. */
  shadeStep: number;
  cell(x: number, y: number, z: number): CellFinish;
}

function uvAt(result: Vector2, normals: ArrayLike<number>, index: number,
  x: number, y: number, finish: CellFinish, shadeStep: number): void {
  // Wrap the cut edge of each outer cell in its own enamel. At grazing angles this
  // also prevents subpixels on shared cube edges from drawing a dark grid.
  const nx=normals[index], ny=normals[index+1], nz=normals[index+2];
  const rect = nz < 0 || (nz === 0 && finish.front.z !== 0) ? finish.front : finish.back;
  if (!rect.z) {
    const tone = ny > 0 ? 1 : ny < 0 ? 2 : nx > 0 ? 3 : nx < 0 ? 4 : 0;
    result.set(rect.x + tone*shadeStep, rect.y);
    return;
  }
  result.set(rect.x + x * rect.z, rect.y + y * rect.w);
}

export function particleSurface(source: Mesh, size: number, surface: VoxelSurface,
  cells: readonly { finish?: CellFinish }[]) {
  const normals = source.getVerticesData('normal')!;
  return (particle: SolidParticle, vertex: SolidParticleVertex, index: number) =>
    uvAt(vertex.uv, normals, index*3, vertex.x / size + .5, vertex.y / size + .5,
      cells[particle.idxInShape].finish!, surface.shadeStep);
}

export function paintLooseCube(mesh: Mesh, size: number, surface: VoxelSurface, finish: CellFinish): void {
  const pos = mesh.getVerticesData('position')!, normals = mesh.getVerticesData('normal')!;
  const uv = new Float32Array(pos.length / 3 * 2), sample = Vector2.Zero();
  for (let i = 0; i < pos.length / 3; i++) {
    uvAt(sample, normals, 3*i, pos[3*i]/size+.5, pos[3*i+1]/size+.5, finish, surface.shadeStep);
    sample.toArray(uv,2*i);
  }
  mesh.setVerticesData('uv',uv);
  mesh.material = surface.material;
}

/** Thin instances share one unit cube. Only the two atlas rectangles vary per chip. */
export function createChipAtlasMaterial(scene: Scene, surface: VoxelSurface): ShaderMaterial {
  const mat = new ShaderMaterial('batched-voxel-atlas',scene,{
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 frontRect, backRect;
      uniform mat4 viewProjection;
      uniform float shadeStep;
      varying vec2 sampleUV;
      #include<instancesDeclaration>
      void main() {
        #include<instancesVertex>
        vec4 rect = normal.z < -0.5 || (abs(normal.z) < 0.5 && frontRect.z != 0.0) ? frontRect : backRect;
        float tone = normal.y > 0.5 ? 1.0 : normal.y < -0.5 ? 2.0 : normal.x > 0.5 ? 3.0 : normal.x < -0.5 ? 4.0 : 0.0;
        sampleUV = rect.z != 0.0 ? rect.xy + (position.xy + 0.5) * rect.zw : rect.xy + vec2(tone * shadeStep, 0.0);
        gl_Position = viewProjection * finalWorld * vec4(position, 1.0);
      }`,
    fragmentSource: `
      precision mediump float;
      uniform sampler2D atlas;
      varying vec2 sampleUV;
      void main() { gl_FragColor = vec4(texture2D(atlas, sampleUV).rgb, 1.0); }`
  },{attributes:['position','normal','frontRect','backRect'],uniforms:['world','viewProjection','shadeStep'],samplers:['atlas']});
  mat.setTexture('atlas',surface.material.diffuseTexture!);
  mat.setFloat('shadeStep',surface.shadeStep);
  return mat;
}
