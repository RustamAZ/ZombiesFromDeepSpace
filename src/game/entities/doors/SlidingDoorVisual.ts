import { Color3, Scene, Vector3 } from '@babylonjs/core';
import { VoxelModel } from '../../systems/destruction/VoxelModel';
import type { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import type { VoxVoxel } from '../../systems/destruction/VoxAsset';
import type { PassageDoorSkin } from './PassageDoorSkin';

const palette=['#EB744C','#D55A40','#FFD36A','#F4EBCB','#354754'].map(Color3.FromHexString);

function workshopPanelColor(x: number, y: number, columns: number, rows: number): number {
  const r=Math.hypot(x-(columns-1)/2,y-(rows-1)/2);
  return r<=1.2?4:r<=2.35?3:r<=3.45?2:y%3===0 || (x+2*Math.floor(y/3))%5===0?1:0;
}

export class SlidingDoorVisual {
  readonly left: VoxelModel;
  readonly right: VoxelModel;
  private readonly closedLeft: Vector3;
  private readonly closedRight: Vector3;
  constructor(scene: Scene, debris: VoxelDebrisController, position: Vector3,
    private readonly yaw: number, columns: number, height: number, private readonly layers: number, private readonly cell: number,
    private readonly skin?: PassageDoorSkin) {
    const rows=Math.round(height/this.cell);
    const leftColumns=Math.floor(columns/2), rightColumns=columns-leftColumns;
    this.left=this.createHalf(scene,debris,leftColumns,rows,0,columns);
    this.right=this.createHalf(scene,debris,rightColumns,rows,leftColumns,columns);
    this.closedLeft=position.add(this.axis(this.cell/2-rightColumns*this.cell/2));
    this.closedRight=position.add(this.axis(this.cell/2+leftColumns*this.cell/2));
    this.setOffset(0);
  }
  setOffset(distance: number): void {
    this.left.setPose(this.closedLeft.add(this.axis(-distance)),this.yaw);
    this.right.setPose(this.closedRight.add(this.axis(distance)),this.yaw);
  }
  private axis(amount: number): Vector3 { return new Vector3(Math.cos(this.yaw)*amount,0,-Math.sin(this.yaw)*amount); }
  private createHalf(scene: Scene, debris: VoxelDebrisController, columns: number, rows: number,
    firstColumn: number, totalColumns: number): VoxelModel {
    const voxels: VoxVoxel[]=[];
    for (let across=0;across<columns;++across) for (let y=0;y<rows;++y) for (let depth=0;depth<this.layers;++depth) {
      const color=this.skin?.coreColorIndex(across,y,depth) ?? workshopPanelColor(firstColumn+across,y,totalColumns,rows);
      // Vox asset uses x and y for the floor plane and z for height.
      voxels.push({x:across,y:depth,z:y,colorIndex:color});
    }
    return VoxelModel.fromData(scene, {
      // Parsed VOX data stores X and Y on the floor plane, with Z as height.
      size: new Vector3(columns,this.layers,rows),
      voxels,
      palette: this.skin?.corePalette ?? palette
    }, Vector3.Zero(), debris, this.cell, 0, this.skin?.leaf(firstColumn > 0,columns,rows,this.layers));
  }
}
