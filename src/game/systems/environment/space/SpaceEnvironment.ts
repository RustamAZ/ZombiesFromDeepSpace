import { Mesh, MeshBuilder, Scene, type Vector3 } from '@babylonjs/core';
import type { GalaxyTravel } from '../../galaxy/GalaxyTravel';
import { PlanetOrbit } from './PlanetOrbit';
import { Starfield } from './Starfield';
import { Environment } from '../Environment';
import { spaceEnvironmentConfig, type SpaceEnvironmentConfig } from './config';

export class SpaceEnvironment extends Environment {
  private readonly dome: Mesh;
  private readonly sky: Starfield;
  private unsubscribe?: () => void;
  private orbit?: PlanetOrbit;

  constructor(scene: Scene, private readonly config: SpaceEnvironmentConfig = spaceEnvironmentConfig) {
    super();
    this.sky = new Starfield(scene);

    this.dome = MeshBuilder.CreateSphere('space-environment-dome', {
      diameter: config.diameter,
      segments: config.segments,
      sideOrientation: Mesh.BACKSIDE
    }, scene);
    this.dome.position.copyFromFloats(...config.position);
    this.dome.scaling.copyFromFloats(...config.scale);
    this.dome.material = this.sky.material;
    this.dome.isPickable = false;
    this.dome.checkCollisions = false;
    this.dome.alwaysSelectAsActiveMesh = true;
  }

  followOrbit(travel: GalaxyTravel, center: Vector3): void {
    this.unsubscribe?.();
    this.orbit?.dispose();
    this.orbit = new PlanetOrbit(this.dome.getScene(), travel, center);
    this.sky.setOrbit(travel.current);
    this.unsubscribe = travel.subscribe(() => this.sky.setOrbit(travel.current));
  }

  update(dt: number): void {
    this.dome.rotation.y += this.config.angularSpeed * dt;
    this.orbit?.update(dt);
  }

  dispose(): void {
    this.unsubscribe?.();
    this.orbit?.dispose();
    this.dome.dispose();
    this.sky.dispose();
  }
}
