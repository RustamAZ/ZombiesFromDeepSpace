import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';
import { Environment } from '../Environment';
import { spaceEnvironmentConfig, type SpaceEnvironmentConfig } from './config';

export class SpaceEnvironment extends Environment {
  private readonly dome: Mesh;
  private readonly material: StandardMaterial;
  private readonly panorama: Texture;

  constructor(scene: Scene, private readonly config: SpaceEnvironmentConfig = spaceEnvironmentConfig) {
    super();
    this.panorama = new Texture(config.panoramaUrl, scene, true, false, Texture.NEAREST_SAMPLINGMODE);
    this.panorama.wrapU = Texture.WRAP_ADDRESSMODE;
    this.panorama.wrapV = Texture.CLAMP_ADDRESSMODE;

    this.material = new StandardMaterial('space-environment-material', scene);
    this.material.disableLighting = true;
    this.material.diffuseColor = Color3.Black();
    this.material.specularColor = Color3.Black();
    this.material.emissiveTexture = this.panorama;
    this.material.backFaceCulling = false;

    this.dome = MeshBuilder.CreateSphere('space-environment-dome', {
      diameter: config.diameter,
      segments: config.segments,
      sideOrientation: Mesh.BACKSIDE
    }, scene);
    this.dome.position.copyFromFloats(...config.position);
    this.dome.scaling.copyFromFloats(...config.scale);
    this.dome.material = this.material;
    this.dome.isPickable = false;
    this.dome.checkCollisions = false;
    this.dome.alwaysSelectAsActiveMesh = true;
  }

  update(dt: number): void {
    this.dome.rotation.y += this.config.angularSpeed * dt;
  }

  dispose(): void {
    this.dome.dispose();
    this.material.dispose();
    this.panorama.dispose();
  }
}
