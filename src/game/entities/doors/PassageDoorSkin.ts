import { Color3, Material, Scene, StandardMaterial, Texture, Vector4 } from '@babylonjs/core';
import type { VoxelSurface } from '../../systems/destruction/VoxelSurface';

/** Orthographic front and rear bakes of the reactor exit. UVs start at the bottom left. */
export class PassageDoorSkin {
  private readonly material: StandardMaterial;
  private readonly coreTones = [444,470,496].map(v => new Vector4(64/1024,v/512,0,0));
  readonly corePalette = ['#b45738','#c25e3c','#cf6440'].map(Color3.FromHexString);

  constructor(scene: Scene, readonly inspectionWindow=false) {
    this.material = new StandardMaterial('reactor-door-enamel',scene);
    this.material.disableLighting = true;
    this.material.emissiveColor = Color3.White();
    const file=inspectionWindow ? 'cryo-inspection.png' : 'PassageLeaves.png';
    const texture=new Texture(`${import.meta.env.BASE_URL}assets/models/${file}`,scene);
    this.material.diffuseTexture=texture;
    if (inspectionWindow) {
      texture.hasAlpha=true;
      this.material.useAlphaFromDiffuseTexture=true;
      this.material.transparencyMode=Material.MATERIAL_ALPHATEST;
    }
  }

  coreColorIndex(x: number, y: number, z: number): number {
    return (x*7 + y*11 + z) % this.corePalette.length;
  }

  leaf(right: boolean, columns: number, rows: number, layers: number): VoxelSurface {
    // Both sides of the inspection panes are transparent, but retain solid destructible cells.
    if (this.inspectionWindow) return {
      material:this.material,shadeStep:0,
      cell:(x,y,z)=>{
        const col=x+(right ? columns : 0);
        const fromSeam=right ? x : columns-1-x;
        const glass=(y===5 || y===6) && fromSeam>=1 && fromSeam<=6;
        const face=new Vector4(col*45/864,y*45/576,45/864,45/576);
        const rim=(fromSeam<=7 && (y===4 || y===7)) || ((fromSeam===0 || fromSeam===7) && (y===5 || y===6));
        const edge=rim ? new Vector4(195/864,211/576,0,0)
          : new Vector4((819+18*this.coreColorIndex(x,y,z))/864,560/576,0,0);
        const pane=new Vector4(225/864,270/576,0,0);
        return {front:glass ? pane : z===0 ? face : edge, back:glass ? pane : z===layers-1 ? face : edge};
      }
    };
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
