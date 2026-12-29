import { type InstancedMesh, type Mesh, type Scene, Vector3 } from '@babylonjs/core';
import { airlockDebrisConfig as debris, trashAirlockConfig } from './config';
import { createAirlockDebris, fragmentCount } from './AirlockDebris';
import { AirlockPile } from './AirlockPile';
import type { AirlockPanel } from './AirlockPanel';

interface Fragment {
  mesh:InstancedMesh;
  scale:number;
  depth:number;
  speed:number;
  drift:number;
  lift:number;
  spin:Vector3;
}

export class TrashAirlockVisual {
  readonly buttonPosition:Vector3;
  readonly chamberTarget:Vector3;
  private ready?:boolean;
  private readonly cargo:Fragment[]=[];
  private readonly pile=new AirlockPile();
  private readonly flying:Fragment[]=[];
  private readonly cargoSources:Mesh[]=[];

  constructor(private readonly scene:Scene,readonly wallCenter:Vector3,private readonly outward:Vector3,
    private readonly across:Vector3,private readonly panel:AirlockPanel,
    private readonly width:number=trashAirlockConfig.chamberWidth,private readonly floorHeight=0,target?:Vector3) {
    this.buttonPosition=panel.buttonPosition;
    this.chamberTarget=target ?? this.point(0,0.65,0.95);
    this.setReady(false);
  }

  containsChamber(point:Readonly<Vector3>):boolean {
    const offset=new Vector3(point.x-this.wallCenter.x,0,point.z-this.wallCenter.z);
    const depth=Vector3.Dot(offset,this.outward);
    const across=Vector3.Dot(offset,this.across);
    return depth>=-0.25 && depth<=trashAirlockConfig.chamberLength+0.25 &&
      Math.abs(across)<=this.width/2+0.2;
  }

  setReady(ready:boolean):void {
    if(this.ready===ready) return;
    this.ready=ready;this.panel.setReady(ready);
  }
  setOuterProgress(progress:number):void {
    this.panel.setOuterProgress(Math.max(0,Math.min(1,progress)));
  }
  press():void { this.panel.press?.(); }
  setCargo(amount:number):void {
    const count=Math.max(0,Math.min(amount,debris.maxVisiblePieces));
    if(count<this.cargo.length){
      for(const piece of this.cargo)piece.mesh.dispose();
      this.cargo.length=0;
      this.pile.clear();
    }
    for(let i=this.cargo.length;i<count;++i) {
      const kind=i%fragmentCount;
      const source=this.cargoSources[kind] ??= createAirlockDebris(this.scene,kind);
      const mesh=source.createInstance('airlock-trash-piece');
      mesh.isVisible=true;
      mesh.isPickable=false;
      const scale=(.84+Math.random()*.3)*Math.min(1,this.width/4);
      mesh.scaling.setAll(scale);
      // Let long panels rest on their broad sides, sometimes upside down.
      const roll=Math.random()*2;
      mesh.rotation.set((Math.random()-.5)*1.8,(Math.random()-.5)*2.6,
        Math.floor(roll)*Math.PI+(roll%1-.5)*1.4);
      const landing=this.pile.drop(source,mesh.rotation,scale);
      const depth=trashAirlockConfig.chamberLength/2+landing.z;
      mesh.position.copyFrom(this.point(landing.x,this.floorHeight+landing.y,depth));
      mesh.rotation.y+=Math.atan2(this.outward.x,this.outward.z);
      this.cargo.push({mesh,scale,depth,
        speed:debris.speedMetersPerSecond*(.88+Math.random()*.35),
        drift:(Math.random()*2-1)*debris.maxDriftMetersPerSecond,
        lift:.65+Math.random()*1.7,
        spin:new Vector3(Math.random()*4-2,Math.random()*5-2.5,Math.random()*4-2)});
    }
  }
  beginEject():void {
    this.flying.push(...this.cargo);
    this.cargo.length=0;
    this.pile.clear();
  }
  update(dt:number):void {
    this.panel.update?.(dt);
    // The flight continues through the glass even after the hatch closes.
    for(let i=this.flying.length-1;i>=0;--i){
      const piece=this.flying[i], mesh=piece.mesh;
      const forward=piece.speed*dt;
      piece.depth+=forward;
      const distance=piece.depth-trashAirlockConfig.chamberLength;
      if(distance>=debris.vanishBeyondHatchMeters){
        mesh.dispose();
        this.flying.splice(i,1);
        continue;
      }
      const lateral=piece.drift*Math.min(dt,Math.max(0,distance)/piece.speed);
      mesh.position.addInPlaceFromFloats(this.outward.x*forward+this.across.x*lateral,piece.lift*dt,
        this.outward.z*forward+this.across.z*lateral);
      piece.spin.scaleAndAddToRef(dt,mesh.rotation);
      if(distance>debris.shrinkStartBeyondHatchMeters){
        const t=(distance-debris.shrinkStartBeyondHatchMeters)/
          (debris.vanishBeyondHatchMeters-debris.shrinkStartBeyondHatchMeters);
        mesh.scaling.setAll(piece.scale*(1-t*t*(3-2*t)));
      }
    }
  }
  dispose():void {
    for(const source of this.cargoSources) source.dispose(false,true);
    this.cargoSources.length=0;
    this.cargo.length=0;
    this.flying.length=0;
    this.panel.dispose();
  }

  private point(across:number,y:number,out:number):Vector3 {
    return this.wallCenter.add(this.across.scale(across)).add(this.outward.scale(out)).add(new Vector3(0,y,0));
  }
}
