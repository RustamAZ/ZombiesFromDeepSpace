import { Color3, RawTexture, ShaderMaterial, Texture, type Scene } from '@babylonjs/core';
import type { Planet } from '../../galaxy/GalaxyTravel';
import { orbitSkies, skyPalettes, starLayers } from './config';

function createStars(scene: Scene) {
  const size = 1024;
  const pixels = new Uint8Array(size * size * 4);
  // Keep the visual pattern reproducible without consuming campaign randomness.
  let seed = 53921;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const layers = [starLayers.sparse, starLayers.medium, starLayers.dense];
  layers.forEach((count, channel) => {
    for (let i = 0; i < count; i++) {
      const x = Math.floor(random() * size);
      // Uniform area on the sphere, including the poles.
      const y = Math.floor(Math.acos(1 - 2 * random()) * size / Math.PI);
      const brightness = (0.6 + random() * 0.4) * (1 - channel * 0.16);
      const radius = random() < 0.09 ? 1 : 0;
      for (let dy = -radius; dy <= radius; dy++) {
        if (y + dy < 0 || y + dy >= size) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const index = ((y + dy) * size + (x + dx + size) % size) * 4 + channel;
          const falloff = dx || dy ? (dx && dy ? 0.1 : 0.35) : 1;
          pixels[index] = Math.max(pixels[index], 255 * brightness * falloff);
        }
      }
    }
  });
  const texture = RawTexture.CreateRGBATexture(pixels, size, size, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  texture.wrapU = Texture.WRAP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  return texture;
}

export class Starfield {
  readonly material: ShaderMaterial;

  constructor(scene: Scene) {
    this.material = new ShaderMaterial('space-environment-material', scene, {
      vertexSource: `
        precision highp float;
        attribute vec3 position;
        attribute vec2 uv;
        uniform mat4 worldViewProjection;
        uniform float offset, riftOffset;
        varying vec2 starUV;
        varying vec2 riftUV;
        varying float altitude;
        void main() {
          vec3 dir = normalize(position);
          altitude = dir.y + 0.045 * dir.z;
          starUV = vec2(uv.x * 2.0 + offset, uv.y);
          riftUV = vec2(uv.x * 5.0 + riftOffset, 0.565 - dir.y * 0.86);
          gl_Position = worldViewProjection * vec4(position, 1.0);
        }`,
      fragmentSource: `
        precision highp float;
        varying vec2 starUV;
        varying vec2 riftUV;
        varying float altitude;
        uniform sampler2D stars;
        uniform sampler2D nebula;
        uniform float rifts;
        uniform vec3 zenith, horizon, glow, layers;
        void main() {
          vec3 sky = mix(horizon, zenith, smoothstep(0.0, 0.52, altitude));
          sky = mix(sky, glow, smoothstep(-0.21, 0.28, -altitude));
          float light = dot(texture2D(stars, starUV).rgb, layers);
          if (rifts > 0.0) {
            vec2 edge = abs(vec2(fract(riftUV.x), riftUV.y) - 0.5);
            float fade = 1.0 - smoothstep(0.39, 0.5, max(edge.x, edge.y));
            sky += texture2D(nebula, riftUV).rgb * fade * 0.85;
            light *= 0.36;
          }
          gl_FragColor = vec4(mix(sky, vec3(1.0), min(light, 1.0)), 1.0);
        }`
    }, {
      attributes: ['position', 'uv'],
      uniforms: ['worldViewProjection', 'offset', 'riftOffset', 'zenith', 'horizon', 'glow', 'layers', 'rifts'],
      samplers: ['stars', 'nebula']
    });
    this.material.setTexture('stars', createStars(scene));
    const nebula = new Texture(`${import.meta.env.BASE_URL}assets/images/environment/nebula-rifts.webp`, scene, false, false);
    nebula.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.material.setTexture('nebula', nebula);
    this.setOrbit();
  }

  setOrbit(planet?: Planet) {
    const [palette, density, riftOffset = 0] = planet ? orbitSkies[planet.type] : ['black', 'medium'] as const;
    const [zenith, horizon, glow] = skyPalettes[palette];
    this.material.setFloat('rifts', palette === 'rifts' ? 1 : 0);
    this.material.setFloat('riftOffset', riftOffset);
    this.material.setColor3('zenith', Color3.FromHexString(zenith));
    this.material.setColor3('horizon', Color3.FromHexString(horizon));
    this.material.setColor3('glow', Color3.FromHexString(glow));
    const brightness = palette === 'black' ? 1.65 : 1;
    this.material.setColor3('layers', new Color3(1, density === 'sparse' ? 0 : 1, density === 'dense' ? 1 : 0).scale(brightness));
    this.material.setFloat('offset', ((planet?.seed ?? 0) % 1024) / 1024);
  }

  dispose() {
    this.material.dispose(false, true);
  }
}
