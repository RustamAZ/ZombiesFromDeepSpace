import { Color3, Mesh, Scene, StandardMaterial, Vector3, VertexData } from '@babylonjs/core';
import { VoxelModel } from '../../systems/destruction/VoxelModel';
import type { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import type { VoxVoxel } from '../../systems/destruction/VoxAsset';
import type { PassageDoorSkin } from './PassageDoorSkin';
import { doorRepairPreview } from './config';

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
  private preview?: Mesh;
  private readonly rows: number;
  constructor(private readonly scene: Scene, debris: VoxelDebrisController, private readonly position: Vector3,
    private readonly yaw: number, private readonly columns: number, height: number, private readonly layers: number, private readonly cell: number,
    private readonly skin?: PassageDoorSkin) {
    const rows=Math.round(height/this.cell);
    this.rows=rows;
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

  setRepairPreview(visible: boolean): void {
    if (visible && !this.preview) this.preview = this.createRepairPreview();
    this.preview?.setEnabled(visible);
  }

  disposeRepairPreview(): void {
    this.preview?.material?.dispose(); // The atlas belongs to the door skin.
    this.preview?.dispose();
    this.preview = undefined;
  }

  private createRepairPreview(): Mesh {
    const { scene, columns, rows, layers, cell, skin } = this;
    const mesh = new Mesh('door-repair-preview', scene);
    mesh.position.copyFrom(this.position);
    mesh.rotation.y = this.yaw;
    mesh.isPickable = mesh.checkCollisions = false;
    const material = new StandardMaterial('door-repair-preview', scene);
    material.alpha = doorRepairPreview.opacity;
    material.specularColor = Color3.Black();
    mesh.material = material;

    // Reconstruct just the two faces from the original layout, even if both leaves are gone.
    // Recess them slightly so intact voxels occlude the corresponding parts of the preview.
    const positions: number[] = [], normals: number[] = [], indices: number[] = [];
    const uvs: number[] = [], colors: number[] = [];
    const corners = [[0,0],[1,0],[1,1],[0,1]];
    const halfDepth = layers * cell / 2 - doorRepairPreview.insetMeters;
    const left = Math.floor(columns / 2);
    for (const right of [false, true]) {
      const width = right ? columns - left : left;
      const surface = skin?.leaf(right, width, rows, layers);
      if (surface) {
        material.disableLighting = true;
        material.emissiveColor = Color3.White();
        material.diffuseTexture = surface.material.diffuseTexture;
        material.useAlphaFromDiffuseTexture = surface.material.useAlphaFromDiffuseTexture;
      }
      for (let x = 0; x < width; x++) for (let y = 0; y < rows; y++) {
        const col = right ? left + x : x;
        const color = palette[workshopPanelColor(col, y, columns, rows)];
        for (const side of [-1, 1]) {
          const rect = side < 0 ? surface?.cell(x, y, 0).front : surface?.cell(x, y, layers - 1).back;
          const i = positions.length / 3;
          for (const [u, v] of corners) {
            positions.push((col + u - columns / 2) * cell, (y + v) * cell, side * halfDepth - cell / 2);
            normals.push(0, 0, side);
            if (rect) uvs.push(rect.x + u * rect.z, rect.y + v * rect.w);
            else colors.push(color.r, color.g, color.b, 1);
          }
          if (side < 0) indices.push(i,i+1,i+2, i,i+2,i+3);
          else indices.push(i,i+2,i+1, i,i+3,i+2);
        }
      }
    }
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.indices = indices;
    if (skin) data.uvs = uvs;
    else data.colors = colors;
    data.applyToMesh(mesh);
    return mesh;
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
