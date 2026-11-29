import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { trashAirlockConfig } from './config';

const debrisColors=['#EE6748','#FFCB46','#9CDED0','#58717D','#F2ECCD'];

export class TrashAirlockVisual {
  readonly buttonPosition:Vector3;
  readonly chamberTarget:Vector3;
  private readonly buttonLamp:StandardMaterial;
  private readonly buttonMeshes:readonly [Mesh,Mesh];
  private readonly outerPanels:readonly [Mesh,Mesh];
  private readonly outerClosed:readonly [Vector3,Vector3];
  private readonly cargo:Mesh[]=[];
  private ejecting=false;

  constructor(private readonly scene:Scene,readonly wallCenter:Vector3,private readonly outward:Vector3,
    private readonly across:Vector3,private readonly yaw:number) {
    this.buttonPosition=this.point(trashAirlockConfig.innerDoorWidth/2+0.75,1.2,-0.28);
    this.chamberTarget=this.point(0,0.65,0.95);
    const housing=this.box('airlock-button-housing','#223D4B',this.buttonPosition,0.38,1.05,0.2);
    housing.rotation.y=yaw;
    const lamp=this.box('airlock-button-lamp','#EE6748',this.buttonPosition.subtract(this.outward.scale(0.13)),0.28,0.78,0.09);
    lamp.rotation.y=yaw; this.buttonLamp=lamp.material as StandardMaterial; this.buttonMeshes=[housing,lamp];
    const outerCenter=this.point(0,1.5,trashAirlockConfig.chamberLength);
    const half=trashAirlockConfig.innerDoorWidth/4;
    const left=this.box('airlock-outer-left','#D85840',outerCenter.add(across.scale(-half)),
      trashAirlockConfig.innerDoorWidth/2,3,0.18);
    const right=this.box('airlock-outer-right','#D85840',outerCenter.add(across.scale(half)),
      trashAirlockConfig.innerDoorWidth/2,3,0.18);
    left.rotation.y=right.rotation.y=yaw;
    this.outerPanels=[left,right]; this.outerClosed=[left.position.clone(),right.position.clone()];
  }

  containsChamber(point:Readonly<Vector3>):boolean {
    const offset=new Vector3(point.x-this.wallCenter.x,0,point.z-this.wallCenter.z);
    const depth=Vector3.Dot(offset,this.outward);
    const across=Vector3.Dot(offset,this.across);
    return depth>=-0.25 && depth<=trashAirlockConfig.chamberLength+0.25 &&
      Math.abs(across)<=trashAirlockConfig.chamberWidth/2+0.2;
  }

  setReady(ready:boolean):void {
    const color=Color3.FromHexString(ready?'#66D58A':'#EE6748');
    this.buttonLamp.diffuseColor.copyFrom(color); this.buttonLamp.emissiveColor.copyFrom(color.scale(0.45));
  }
  setOuterProgress(progress:number):void {
    const offset=trashAirlockConfig.innerDoorWidth*0.55*Math.max(0,Math.min(1,progress));
    this.outerPanels[0].position.copyFrom(this.outerClosed[0]).addInPlace(this.across.scale(-offset));
    this.outerPanels[1].position.copyFrom(this.outerClosed[1]).addInPlace(this.across.scale(offset));
  }
  setCargo(amount:number):void {
    for(const cube of this.cargo) cube.dispose(false,true);
    this.cargo.length=0; this.ejecting=false;
    const count=Math.min(amount,trashAirlockConfig.maximumVisualCubes);
    for(let i=0;i<count;++i) {
      const position=this.point((Math.random()-0.5)*(trashAirlockConfig.chamberWidth-1),
        0.18+Math.random()*0.75,0.9+Math.random()*(trashAirlockConfig.chamberLength-1.7));
      const cube=this.box('airlock-trash-cube',debrisColors[i%debrisColors.length],position,
        0.18+Math.random()*0.18,0.18+Math.random()*0.18,0.18+Math.random()*0.18);
      cube.rotation.set(Math.random(),Math.random(),Math.random()); this.cargo.push(cube);
    }
  }
  beginEject():void { this.ejecting=true; }
  update(dt:number):void {
    if(!this.ejecting) return;
    for(const cube of this.cargo) {
      cube.position.addInPlace(this.outward.scale(trashAirlockConfig.cubeSpeed*dt));
      cube.position.addInPlace(this.across.scale((trashAirlockConfig.cubeAcrossSpeed+Math.random()-0.5)*dt));
      cube.rotation.addInPlaceFromFloats(dt*2.2,dt*1.4,dt*1.8);
    }
  }
  clearCargo():void {
    for(const cube of this.cargo) cube.dispose(false,true);
    this.cargo.length=0; this.ejecting=false;
  }
  dispose():void {
    this.clearCargo();
    for(const mesh of [...this.buttonMeshes,...this.outerPanels]) mesh.dispose(false,true);
  }

  private point(across:number,y:number,out:number):Vector3 {
    return this.wallCenter.add(this.across.scale(across)).add(this.outward.scale(out)).add(new Vector3(0,y,0));
  }
  private box(name:string,color:string,position:Vector3,width:number,height:number,depth:number):Mesh {
    const mesh=MeshBuilder.CreateBox(name,{width,height,depth},this.scene); mesh.position.copyFrom(position);
    const material=new StandardMaterial(`${name}-material`,this.scene);
    material.diffuseColor=Color3.FromHexString(color); material.specularColor=Color3.Black();
    mesh.material=material; mesh.isPickable=false; return mesh;
  }
}
