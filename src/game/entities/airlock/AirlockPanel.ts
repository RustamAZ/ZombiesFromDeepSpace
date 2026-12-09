import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { trashAirlockConfig } from './config';

export interface AirlockPanel {
  readonly buttonPosition:Vector3;
  setReady(ready:boolean):void;
  setOuterProgress(progress:number):void;
  press?():void;
  update?(dt:number):void;
  dispose():void;
}

/** Side-wall airlocks on maps with the original two-leaf gate. */
export class SlidingAirlockPanel implements AirlockPanel {
  readonly buttonPosition:Vector3;
  private readonly meshes:Mesh[]=[];
  private readonly lamp:StandardMaterial;
  private readonly closed:Vector3[];
  private readonly leaves:Mesh[];

  constructor(scene:Scene, wall:Vector3, outward:Vector3, private readonly across:Vector3, yaw:number) {
    const cfg=trashAirlockConfig;
    const point=(x:number,y:number,z:number)=>wall.add(across.scale(x)).addInPlace(outward.scale(z)).addInPlaceFromFloats(0,y,0);
    const box=(name:string,color:string,position:Vector3,width:number,height:number,depth:number)=>{
      const mesh=MeshBuilder.CreateBox(name,{width,height,depth},scene);
      mesh.position.copyFrom(position); mesh.rotation.y=yaw; mesh.isPickable=false;
      const paint=new StandardMaterial(name+'-material',scene);
      paint.diffuseColor=Color3.FromHexString(color);paint.specularColor=Color3.Black();mesh.material=paint;
      this.meshes.push(mesh);return mesh;
    };
    this.buttonPosition=point(cfg.innerDoorWidth/2+.75,1.2,-.28);
    box('airlock-button-housing','#223D4B',this.buttonPosition,.38,1.05,.2);
    this.lamp=box('airlock-button-lamp','#EE6748',this.buttonPosition.subtract(outward.scale(.13)),.28,.78,.09).material as StandardMaterial;
    this.closed=[-1,1].map(sign=>point(sign*cfg.innerDoorWidth/4,1.5,cfg.chamberLength));
    this.leaves=this.closed.map((pos,i)=>box(i?'airlock-outer-right':'airlock-outer-left','#D85840',pos,cfg.innerDoorWidth/2,3,.18));
  }
  setReady(ready:boolean):void {
    const color=Color3.FromHexString(ready?'#66D58A':'#EE6748');
    this.lamp.diffuseColor.copyFrom(color);this.lamp.emissiveColor.copyFrom(color.scale(.45));
  }
  setOuterProgress(progress:number):void {
    const offset=this.across.scale(trashAirlockConfig.innerDoorWidth*.55*progress);
    this.leaves[0].position.copyFrom(this.closed[0]).subtractInPlace(offset);
    this.leaves[1].position.copyFrom(this.closed[1]).addInPlace(offset);
  }
  dispose():void { for(const mesh of this.meshes) mesh.dispose(false,true); }
}
