import { Color3, Matrix, Mesh, type Scene, StandardMaterial, Vector3, VertexData } from '@babylonjs/core';

export type Point = [number, number];
type Layer = [height:number, scale:number, color:string];

/** Batch solid, flat-shaded parts into one vertex-coloured mesh. */
export class FacetedGeometry {
  private readonly positions:number[]=[];
  private readonly colors:number[]=[];
  private readonly indices:number[]=[];
  private transform=Matrix.Identity();

  at(x:number,y:number,z:number,yaw:number,pitch:number,roll:number,draw:()=>void){
    const parent=this.transform;
    const local=Matrix.RotationYawPitchRoll(yaw,pitch,roll);
    local.setTranslationFromFloats(x,y,z);
    this.transform=local.multiply(parent);
    draw();
    this.transform=parent;
  }

  private face(hex:string,points:Vector3[]){
    const first=this.positions.length/3, color=Color3.FromHexString(hex);
    for(const p of points){
      this.positions.push(p.x,p.y,p.z);
      this.colors.push(color.r,color.g,color.b,1);
    }
    for(let i=2;i<points.length;i++)this.indices.push(first,first+i-1,first+i);
  }

  // Stack convex XZ outlines. Each layer supplies the color of the band below it.
  solid(outline:Point[],layers:Layer[],top?:string){
    let last:Vector3[]=[];
    for(const [height,scale,color] of layers){
      const ring=outline.map(([x,z])=>Vector3.TransformCoordinatesFromFloatsToRef(
        x*scale,height,z*scale,this.transform,new Vector3()));
      if(!last.length)this.face(color,ring.slice().reverse());
      else for(let i=0;i<ring.length;i++){
        const j=(i+1)%ring.length;
        this.face(color,[last[i],last[j],ring[j],ring[i]]);
      }
      last=ring;
    }
    this.face(top ?? layers[layers.length-1][2],last);
  }

  box(color:string,x:number,y:number,z:number,w:number,h:number,d:number,cut=0,top?:string){
    const a=w/2,b=d/2,c=cut;
    const shape:Point[]=cut ? [
      [c-a,-b],[a-c,-b],[a,c-b],[a,b-c],[a-c,b],[c-a,b],[-a,b-c],[-a,c-b]
    ] : [[-a,-b],[a,-b],[a,b],[-a,b]];
    this.at(x,y,z,0,0,0,()=>this.solid(shape,[[-h/2,1,color],[h/2,1,color]],top));
  }

  pixelRow(hex:string,x:number,y:number,z:number,w:number,h:number){
    const corners=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
    this.face(hex,corners.map(([dx,dy])=>Vector3.TransformCoordinates(new Vector3(x+dx,y+dy,z),this.transform)));
  }

  build(scene:Scene,unitMeters=1,name="faceted"){
    const data=new VertexData();
    data.positions=this.positions.map(v=>v*unitMeters);
    data.indices=this.indices;
    data.colors=this.colors;
    const normals:number[]=[];
    VertexData.ComputeNormals(data.positions,this.indices,normals);
    data.normals=normals;
    const mesh=new Mesh(name,scene);
    data.applyToMesh(mesh);
    mesh.isPickable=false;
    const mat=new StandardMaterial(mesh.name,scene);
    mat.emissiveColor=Color3.White().scale(.24);
    mat.specularColor=Color3.Black();
    mesh.material=mat;
    return mesh;
  }
}
