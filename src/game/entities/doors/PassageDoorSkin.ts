import { Color3, Scene, StandardMaterial, Texture, Vector4 } from '@babylonjs/core';
import type { VoxelSurface } from '../../systems/destruction/VoxelSurface';

/** Orthographic front and rear bakes of the reactor exit. UVs start at the bottom left. */
export class PassageDoorSkin {
  private readonly material: StandardMaterial;
  private readonly coreTones = [444,470,496].map(v => new Vector4(64/1024,v/512,0,0));
  readonly corePalette = ['#b45738','#c25e3c','#cf6440'].map(Color3.FromHexString);

  constructor(scene: Scene) {
    this.material = new StandardMaterial('reactor-door-enamel',scene);
    this.material.disableLighting = true;
    this.material.emissiveColor = Color3.White();
    this.material.diffuseTexture = new Texture(`${import.meta.env.BASE_URL}assets/models/PassageLeaves.png`,scene);
  }

  coreColorIndex(x: number, y: number, z: number): number {
    return (x*7 + y*11 + z) % this.corePalette.length;
  }

  leaf(right: boolean, columns: number, rows: number, layers: number): VoxelSurface {
    const du = 252 / columns, dv = 420 / rows;
    return {
      material: this.material,
      shadeStep: 128/1024,
      cell: (x,y,z) => {
        const u = (right ? 252 : 0) + x*du, v = (4+y*dv)/512;
        const inside = this.coreTones[this.coreColorIndex(x,y,z)];
        return {
          front: z === 0 ? new Vector4((4+u)/1024,v,du/1024,dv/512) : inside,
          back: z === layers-1 ? new Vector4((1020-u)/1024,v,-du/1024,dv/512) : inside
        };
      }
    };
  }
}
