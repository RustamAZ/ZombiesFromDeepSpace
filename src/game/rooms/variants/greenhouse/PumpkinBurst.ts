import { ShaderMaterial, type Scene } from '@babylonjs/core';

// The original Blender materials are procedural. Each shell already rotates and shrinks
// on its own baked track, so the two shaders can be shared by all concurrent bursts.
export function plumeMaterial(scene:Scene, smoke:boolean) {
  const material=new ShaderMaterial(smoke?'pumpkin-smoke':'pumpkin-flash',scene,{
    vertexSource:`
      precision highp float;
      attribute vec3 position, normal;
      uniform mat4 world, view, worldViewProjection;
      varying vec3 vNormal, vPoint;
      varying float vSize;
      void main() {
        vNormal = normalize(mat3(view) * mat3(world) * normal);
        vPoint = position;
        vSize = length(world[0].xyz);
        gl_Position = worldViewProjection * vec4(position,1.0);
      }`,
    fragmentSource:`
      precision mediump float;
      varying vec3 vNormal, vPoint;
      varying float vSize;
      void main() {
        vec3 n = normalize(vNormal);
        float face = abs(n.z);
        float light = clamp(0.55 + 0.32*n.y - 0.16*n.x,0.0,1.0);
        #ifdef SMOKE
          float wisps = dot(sin(vPoint*9.0 + vSize*4.0),vec3(0.16));
          float density = smoothstep(0.05,0.88,vSize + 0.27*face + wisps);
          vec3 color = mix(vec3(0.32,0.19,0.34),vec3(0.83,0.49,0.47),light);
          color = mix(color,vec3(1.0,0.72,0.41),pow(1.0-face,2.0));
          gl_FragColor = vec4(color,0.78*density*smoothstep(0.04,0.45,vSize));
        #else
          vec3 fire = mix(vec3(1.0,0.23,0.015),vec3(1.0,0.73,0.03),face);
          float core = smoothstep(0.48,1.25,face*light + 0.28*vSize);
          gl_FragColor = vec4(mix(fire,vec3(1.0,1.0,0.80),core),1.0);
        #endif
      }`
  },{attributes:['position','normal'],uniforms:['world','view','worldViewProjection'],
    defines:smoke ? ['#define SMOKE'] : [],needAlphaBlending:smoke});
  return material;
}
