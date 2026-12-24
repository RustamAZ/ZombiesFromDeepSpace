import { type AbstractMesh, type AssetContainer, Color3, PBRMaterial, Plane, type Material, Vector3 } from '@babylonjs/core';
import type { AirlockPanel } from './AirlockPanel';
import { reactorAirlockConfig as config } from './config';
import { mountLocalizedSign } from '../../shared/rendering/LocalizedSign';
import { seatPanelButton } from '../../shared/models/seatPanelButton';

export class ReactorAirlockPanel implements AirlockPanel {
  readonly buttonPosition:Vector3;
  readonly chamberTarget:Vector3;
  readonly doorTarget:Vector3;
  private readonly button:AbstractMesh;
  private readonly sign:AbstractMesh;
  private readonly restZ:number;
  private pressTime=0;
  private readonly lens:PBRMaterial;
  private readonly sealMaterial:Material;
  private readonly liftInner:(progress:number)=>void;
  private readonly liftOuter:(progress:number)=>void;

  constructor(model:AssetContainer,origin:Vector3) {
    model.meshes[0].position.copyFrom(origin);
    model.addAllToScene();
    const mesh=(name:string)=>{
      const part=model.meshes.find(m=>m.name==='Airlock_'+name+'_LP');
      if(!part) throw new Error('Missing airlock mesh: '+name);
      part.computeWorldMatrix(true);return part;
    };
    const anchor=(name:string)=>{
      const part=model.transformNodes.find(n=>n.name==='Airlock_'+name+'_LP');
      if(!part) throw new Error('Missing airlock marker: '+name);
      part.computeWorldMatrix(true);return part;
    };
    for(const part of model.meshes) part.isPickable=false;
    this.chamberTarget=anchor('LoadTarget').getAbsolutePosition().clone();
    this.doorTarget=anchor('InnerInteract').getAbsolutePosition().clone();
    this.sign=mountLocalizedSign(anchor('HeaderAnchor'), 'airlock');
    this.button=mesh('Button');
    seatPanelButton(this.button);
    this.buttonPosition=this.button.getBoundingInfo().boundingBox.centerWorld.clone();
    this.restZ=this.button.position.z;
    this.lens=mesh('Ready').material as PBRMaterial;
    this.lens.unlit=true;this.lens.emissiveColor.set(0,0,0);
    const header=new Plane(0,1,0,-(origin.y+config.header));
    const inner=mesh('InnerDoor'),outer=mesh('OuterDoor');
    // The painted seals share the hull atlas. Only the moving parts are clipped at the header.
    this.sealMaterial=inner.material!.clone('airlock-retracting-seals')!;
    this.sealMaterial.clipPlane=header;
    inner.material=this.sealMaterial;outer.material=this.sealMaterial;
    const innerGlass=mesh('InnerGlass');
    innerGlass.material!.clipPlane=header;
    // The pane is parented to the lifting frame. Both leave the shot path as the door rises.
    for (const part of [inner,innerGlass]) part.isPickable=part.checkCollisions=true;
    mesh('OuterGlass').material!.clipPlane=header;
    const lift=(leaf:AbstractMesh)=>{
      const travel=leaf.metadata?.gltf?.extras?.travelMeters;
      if(typeof travel!=='number' || !(travel>0)) throw new Error('Missing lift distance on '+leaf.name);
      return (progress:number)=>{
        leaf.position.y=progress*travel;
        leaf.setEnabled(progress<1);
      };
    };
    this.liftInner=lift(inner);this.liftOuter=lift(outer);
  }
  setReady(ready:boolean):void {
    this.lens.albedoColor.copyFrom(Color3.FromHexString(ready?'#85FF72':'#314B42').toLinearSpace());
  }
  setInnerProgress(progress:number):void { this.liftInner(progress); }
  setOuterProgress(progress:number):void { this.liftOuter(progress); }
  press():void { this.pressTime=config.pressSeconds; }
  update(dt:number):void {
    if(this.pressTime<=0) return;
    this.pressTime=Math.max(0,this.pressTime-dt);
    this.button.position.z=this.restZ-config.buttonStroke*Math.sin(Math.PI*this.pressTime/config.pressSeconds);
  }
  dispose():void { this.sign.dispose(); this.sealMaterial.dispose(); }
}
