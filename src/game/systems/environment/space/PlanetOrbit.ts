import { Mesh, ShaderMaterial, TransformNode, type Scene, type Vector3 } from '@babylonjs/core';
import type { GalaxyTravel, Planet } from '../../galaxy/GalaxyTravel';
import { orbitConfig as config } from './config';
import { planetGeometry, satelliteGeometry } from './planetGeometry';

const turn = Math.PI * 2;

// The sun stays in world space as the blocks rotate. Cabin lights never reach the planet.
function sunlight(scene: Scene) {
  return new ShaderMaterial('orbital sunlight', scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 world, worldViewProjection;
      varying vec3 tint;
      void main() {
        vec3 radial = normalize(mat3(world) * position);
        vec3 face = normalize(mat3(world) * normal);
        vec3 sun = normalize(vec3(0.55,0.82,-0.65));
        float day = smoothstep(-0.45,0.95,dot(radial,sun));
        float light = 0.35 + day*0.65 + dot(face,sun)*0.24;
        vec3 dusk = vec3(0.025,0.035,0.105)*(1.0-day);
        float rim = pow(max(0.0,1.0-abs(radial.x)),3.0);
        tint = mix(color.rgb*light + dusk, color.rgb*1.14, color.a) + vec3(0.14,0.38,0.55)*rim;
        gl_Position = worldViewProjection * vec4(position,1.0);
      }`,
    fragmentSource: `
      precision mediump float;
      varying vec3 tint;
      void main() { gl_FragColor = vec4(tint,1.0); }`
  }, { attributes: ['position','normal','color'], uniforms: ['world','worldViewProjection'] });
}

export class PlanetOrbit {
  private readonly root: TransformNode;
  private readonly axis: TransformNode;
  private readonly globe: Mesh;
  private readonly moons: Mesh[];
  private readonly material: ShaderMaterial;
  private current?: Planet;
  private elapsed = 0;

  constructor(scene: Scene, private readonly travel: Pick<GalaxyTravel,'current'>, private readonly center: Vector3) {
    this.root = new TransformNode('planet orbit',scene);
    this.root.rotation.y = -Math.PI/2;
    this.axis = new TransformNode('planet axis',scene);
    this.axis.parent = this.root;
    this.material = sunlight(scene);
    this.globe = new Mesh('orbital planet',scene);
    this.globe.material = this.material;
    this.globe.parent = this.axis;
    this.globe.isPickable = false;

    const moon = new Mesh('satellite',scene);
    moon.parent = this.root;
    moon.material = this.material;
    moon.isPickable = false;
    satelliteGeometry().applyToMesh(moon);
    this.moons = config.satellites.map(({radiusMeters},i) => {
      const satellite = i ? moon.clone('satellite '+i,this.root) : moon;
      satellite.scaling.setAll(radiusMeters);
      return satellite;
    });
    this.update(0);
  }

  update(dt: number) {
    const planet = this.travel.current;
    if (this.current !== planet) {
      if (this.current?.type !== planet.type) planetGeometry(planet.type).applyToMesh(this.globe);
      // Leave space for mesas and reefs, and tip rings towards the window.
      const {type} = planet;
      const tall = type==='coral' || type==='desert';
      const rings = type==='giant' || type==='amethyst' || type==='ice';
      this.globe.scaling.setAll(config.radiusMeters * (tall ? .91 : 1));
      this.axis.position.y = tall ? -1.65 : 0;
      this.axis.rotation.set(rings || tall ? -.45 : -.2,0,rings ? (type==='ice' ? -.27 : .29) : .08);
      this.current = planet;
      this.elapsed = 0;
    }
    // A small arc keeps the planet in sight even during a long stay on one orbit.
    this.elapsed += dt;
    const drift = turn*this.elapsed/config.driftPeriodSeconds;
    this.root.position.set(this.center.x-config.distanceMeters, this.center.y+config.heightMeters+config.verticalDriftMeters*Math.cos(drift),
      this.center.z+config.driftMeters*Math.sin(drift));
    this.globe.rotation.y = .19 + turn*this.elapsed/config.rotationPeriodSeconds;
    for(let i=0;i<this.moons.length;i++){
      const {orbitMeters,periodSeconds,tilt,phase} = config.satellites[i];
      const angle = phase + (planet.seed % 100)/180 + turn*this.elapsed/periodSeconds;
      const depth = orbitMeters*Math.sin(angle);
      const moon = this.moons[i];
      moon.position.set(orbitMeters*Math.cos(angle),depth*Math.sin(tilt),depth*Math.cos(tilt));
      moon.rotation.y = angle;
    }
  }

  dispose() {
    this.root.dispose();
    this.material.dispose();
  }
}
