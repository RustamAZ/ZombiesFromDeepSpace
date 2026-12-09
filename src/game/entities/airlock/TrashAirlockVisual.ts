import { Color3, type InstancedMesh, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { trashAirlockConfig } from './config';
import type { AirlockPanel } from './AirlockPanel';

const debrisColors=['#EE6748','#FFCB46','#9CDED0','#58717D','#F2ECCD'];

export class TrashAirlockVisual {
  readonly buttonPosition:Vector3;
  readonly chamberTarget:Vector3;
  private ready?:boolean;
  private readonly cargo:(Mesh|InstancedMesh)[]=[];
  private readonly cargoSources:Mesh[]=[];
  private ejecting=false;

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
    const count=Math.min(amount,trashAirlockConfig.maximumVisualCubes);
    if(count<this.cargo.length) this.clearCargo();
    for(let i=this.cargo.length;i<count;++i) {
      const color=i%debrisColors.length;
      const source=this.cargoSources[color];
      const cube=source ? source.createInstance('airlock-trash-piece') : this.createCargoSource(color);
      cube.scaling.set(.18+Math.random()*.18,.18+Math.random()*.18,.18+Math.random()*.18);
      cube.position.copyFrom(this.point((Math.random()-.5)*(this.width-1),this.floorHeight+cube.scaling.y/2,
        .9+Math.random()*(trashAirlockConfig.chamberLength-1.7)));
      cube.rotation.y=Math.random()*Math.PI;
      cube.isPickable=false;
      this.cargo.push(cube);
    }
  }
  beginEject():void { this.ejecting=true; }
  update(dt:number):void {
    this.panel.update?.(dt);
    if(!this.ejecting) return;
    const forward=trashAirlockConfig.cubeSpeed*dt;
    const exit=Vector3.Dot(this.wallCenter,this.outward)+trashAirlockConfig.chamberLength;
    for(const cube of this.cargo) {
      cube.position.addInPlaceFromFloats(this.outward.x*forward,0,this.outward.z*forward);
      // Let fragments fan out after clearing the outer frame.
      if(Vector3.Dot(cube.position,this.outward)>exit) {
        const lateral=(trashAirlockConfig.cubeAcrossSpeed+Math.random()-.5)*dt;
        cube.position.addInPlaceFromFloats(this.across.x*lateral,0,this.across.z*lateral);
      }
      cube.rotation.addInPlaceFromFloats(dt*2.2,dt*1.4,dt*1.8);
    }
  }
  clearCargo():void {
    // Disposing a source also releases all its instances.
    for(const source of this.cargoSources) source.dispose(false,true);
    this.cargoSources.length=0;
    this.cargo.length=0; this.ejecting=false;
  }
  dispose():void {
    this.clearCargo();
    this.panel.dispose();
  }

  private point(across:number,y:number,out:number):Vector3 {
    return this.wallCenter.add(this.across.scale(across)).add(this.outward.scale(out)).add(new Vector3(0,y,0));
  }
  private createCargoSource(color:number):Mesh {
    const mesh=MeshBuilder.CreateBox('airlock-trash-cube',{size:1},this.scene);
    const material=new StandardMaterial('airlock-trash-material',this.scene);
    material.diffuseColor=Color3.FromHexString(debrisColors[color]);
    material.specularColor=Color3.Black();
    mesh.material=material;
    this.cargoSources[color]=mesh;
    return mesh;
  }
}
