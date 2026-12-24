import { Mesh, VertexBuffer, VertexData, type StandardMaterial } from '@babylonjs/core';
import { atlasSize, cell, columns, contour, glyphHeight, glyphTop, glyphWidth, glyphs, signs, tile, type Artwork } from './artwork';

function quadUV(uv:number[],at:number,x:number,y:number,w:number,h:number){
  const u=x/atlasSize,v=1-y/atlasSize,r=u+w/atlasSize,b=v-h/atlasSize;
  uv[at]=u;uv[at+1]=b;uv[at+2]=r;uv[at+3]=b;
  uv[at+4]=r;uv[at+5]=v;uv[at+6]=u;uv[at+7]=v;
}

// One mesh and one draw per sign, including the raised rim and counter.
export class ActivitySign {
  readonly mesh:Mesh;
  private uv:number[]=[];
  private kind?:Artwork;
  private digits='';
  private ink=0;
  constructor(material:StandardMaterial){
    this.mesh=new Mesh('activity-sign',material.getScene());
    this.mesh.material=material;
    this.mesh.isPickable=false;
  }

  show(kind:Artwork,digits:string,ink:number){
    if(this.kind!==kind || this.digits.length!==digits.length){
      this.kind=kind;
      this.mesh.name='activity-sign-'+kind;
      this.build(kind,digits,ink);
    }else if(this.digits!==digits || this.ink!==ink){
      this.print(digits,ink);
      this.mesh.updateVerticesData(VertexBuffer.UVKind,this.uv);
    }
    this.mesh.setEnabled(true);
  }

  private print(digits:string,ink:number){
    this.digits=digits;
    this.ink=ink;
    let row=ink;
    for(let i=0;i<digits.length;i++){
      if(digits[i]==='/')row=0;
      quadUV(this.uv,8+i*8,glyphs.indexOf(digits[i])*glyphWidth,glyphTop+row*glyphHeight,glyphWidth,glyphHeight);
    }
  }

  private build(kind:Artwork,digits:string,ink:number){
    const positions:number[]=[],indices:number[]=[],uv=this.uv=[];
    const vertex=(x:number,y:number,z:number)=>positions.push(x/tile-.5,.5-y/tile,z/tile);
    const quad=()=>{
      const i=positions.length/3;
      indices.push(i,i+1,i+2,i,i+2,i+3);
    };
    const index=signs.indexOf(kind);
    const face=(reverse:boolean)=>{
      quad();
      const l=reverse?tile:0,r=tile-l,z=reverse?16:-16;
      vertex(l,tile,z);vertex(r,tile,z);vertex(r,0,z);vertex(l,0,z);
      quadUV(uv,uv.length,index%columns*cell,Math.floor(index/columns)*cell,cell,cell);
    };
    face(false);
    // Counters always face the player. Only the warning plates spin around.
    const spacing=Math.min(39,180/Math.max(1,digits.length));
    const width=digits==='∞'?90:spacing*1.34;
    for(let i=0;i<digits.length;i++){
      quad();
      const x=160+(i-(digits.length-1)/2)*spacing;
      vertex(x-width/2,177,-17);vertex(x+width/2,177,-17);
      vertex(x+width/2,106,-17);vertex(x-width/2,106,-17);
    }
    this.print(digits,ink);
    face(true);
    for(let i=0;i<contour.length;i++){
      const [x,y]=contour[i], [r,b]=contour[(i+1)%contour.length];
      quad();
      vertex(x,y,-16);vertex(r,b,-16);vertex(r,b,16);vertex(x,y,16);
      // Sample gold on the clasp, plum on the casing.
      const clasp=y<37 || b<37;
      quadUV(uv,uv.length,(clasp?150:24)*cell/tile,(clasp?32:b===y?90:b>y?108:190)*cell/tile,1,1);
    }
    const data=new VertexData();
    data.positions=positions;data.indices=indices;data.uvs=uv;
    data.applyToMesh(this.mesh,true);
  }
}
