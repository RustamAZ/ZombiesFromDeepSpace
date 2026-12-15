import { Mesh, PBRMaterial, Quaternion, TransformNode, Vector3, type AssetContainer, type Scene } from '@babylonjs/core';
import { pose, type Motion } from '../../../shared/models/BakedMotion';
import { seatPanelButton } from '../../../shared/models/seatPanelButton';
import { plumeMaterial } from './PumpkinBurst';
import type { PumpkinBed } from './PumpkinBed';
import type { RoomVisibility } from '../../../systems/rooms/RoomVisibility';
import { greenhouseConfig } from './config';

export class PumpkinVisual {
  readonly root:TransformNode;
  private readonly face:Mesh;
  constructor(visual:GreenhouseVisual,parent:TransformNode|null) {
    this.root=new TransformNode('pumpkin',visual.scene);
    this.root.parent=parent;
    visual.copy('Fruit',this.root);
    this.face=visual.copy('Face',this.root) as Mesh;
    const manager=this.face.morphTargetManager!;
    // Each picked or growing fruit can have a different expression.
    if (manager===(visual.part('Face') as Mesh).morphTargetManager) this.face.morphTargetManager=manager.clone();
  }
  animate(seconds:number,fright:boolean) {
    const keys=this.face.morphTargetManager!;
    const pulse=(t:number,c:number,w:number)=>Math.max(0,1-Math.abs(t-c)/w);
    const t=seconds%6;
    const blink=pulse(seconds%3,1,.10);
    for(let i=0;i<keys.numTargets;i++) {
      const key=keys.getTarget(i);
      key.influence=fright ? Number(key.name==='Fright') : key.name==='Blink' ? blink :
        key.name==='Look left' ? pulse(t,1.8,.78)*(1-blink) :
        key.name==='Look right' ? pulse(t,4.7,.86)*(1-blink) : 0;
    }
  }
  dispose() {
    this.face.morphTargetManager?.dispose();
    this.root.dispose();
  }
}

class BedVisual {
  private readonly bed;
  private readonly broken;
  private readonly sprout;
  private readonly fan;
  private readonly fruit;
  private lastStage?:string;
  constructor(visual:GreenhouseVisual,private readonly model:PumpkinBed,inward:number) {
    const node=new TransformNode('pumpkin-bed',visual.scene);
    node.parent=visual.beds;
    node.position.copyFrom(model.feet);
    node.rotation.y=inward*Math.PI/2;
    this.bed=visual.copy('Bed',node);
    this.broken=visual.copy('Broken',node);
    this.sprout=visual.copy('Sprout',node);
    this.fan=visual.copy('Fan',node);
    this.fruit=new PumpkinVisual(visual,node);
    this.update(0);
  }
  update(clock:number,view?:RoomVisibility) {
    if (view && !view.visible(this.model.eyes,1.6)) return;
    const stage=this.model.stage;
    if (stage!==this.lastStage) {
      this.lastStage=stage;
      const intact=stage!=='broken', forming=stage==='forming';
      this.broken.setEnabled(!intact);
      this.bed.setEnabled(intact);
      this.sprout.setEnabled(stage==='sprout');
      this.fan.setEnabled(forming || stage==='ripe');
      this.fruit.root.setEnabled(this.fan.isEnabled());
      this.fruit.root.scaling.setAll(forming ? .66 : 1);
      this.fruit.root.position.set(0,forming ? .84 : .95,.07);
    }
    if (this.fruit.root.isEnabled()) this.fruit.animate(clock,this.model.startled);
  }
  dispose() { this.fruit.dispose(); }
}

export class GreenhouseVisual {
  private readonly flash;
  private readonly smoke;
  private readonly instance;
  private readonly parts=new Map<string,TransformNode>();
  private readonly motions=new Map<string,Motion>();
  private readonly anchors:Record<string,number[]>;
  readonly beds:TransformNode;
  private readonly plants:BedVisual[]=[];
  private readonly bursts:{root:TransformNode; frame:number; tracks:[TransformNode,Motion][]}[]=[];
  private clock=0;

  constructor(readonly scene:Scene,asset:AssetContainer,private readonly origin:Vector3) {
    this.flash=plumeMaterial(scene,false);
    this.smoke=plumeMaterial(scene,true);
    this.instance=asset.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
    const root=this.instance.rootNodes[0] as TransformNode;
    root.rotationQuaternion=Quaternion.Identity();
    root.scaling.setAll(1);
    root.position.copyFrom(origin);
    this.beds=new TransformNode('planting',scene);
    const sources=[...asset.meshes,...asset.transformNodes];
    this.anchors=sources.find(n=>n.name==='Atrium')!.metadata.gltf.extras;
    for (const n of sources) {
      const extras=n.metadata?.gltf?.extras;
      if (extras?.poses) this.motions.set(n.name,extras);
    }
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable=false;
      if (mesh.name.startsWith('Fx_flare')) mesh.material=this.flash;
      if (mesh.name.startsWith('Fx_puff')) mesh.material=this.smoke;
      if (mesh.material instanceof PBRMaterial) {
        mesh.material.unlit=true;
        mesh.material.backFaceCulling=false;
      }
    }
    for (const n of root.getChildren()) {
      if (!(n instanceof TransformNode)) continue;
      this.parts.set(n.name,n);
      if (!['Atrium','Glass','Soda_Button','Soda_Dispensed'].includes(n.name)) n.setEnabled(false);
    }
    this.soda(0);
    seatPanelButton(this.part('Soda_Button'),this.part('Atrium'));
  }
  soda(seconds:number) {
    for (const name of ['Soda_Button','Soda_Dispensed']) pose(this.part(name),this.motions.get(name)!,1+seconds*24);
  }
  anchor(name:string) { return this.origin.add(Vector3.FromArray(this.anchors[name])); }
  part(name:string) {
    const node=this.parts.get(name);
    if (!node) throw new Error('Missing greenhouse node '+name);
    return node;
  }
  copy(name:string,parent:TransformNode) {
    const node=this.part(name).clone(name,parent,false)!;
    node.setEnabled(true);
    return node;
  }
  plant(bed:PumpkinBed,inward:number) { this.plants.push(new BedVisual(this,bed,inward)); }
  burst(position:Vector3) {
    const root=new TransformNode('pumpkin-burst',this.scene);
    root.position.copyFrom(position).addInPlaceFromFloats(0,-.95,-.07);
    const tracks:[TransformNode,Motion][]=[];
    for (const [name,motion] of this.motions) if (name.startsWith('Fx_')) {
      const node=this.copy(name,root);
      pose(node,motion,120);
      tracks.push([node,motion]);
    }
    this.bursts.push({root,frame:120,tracks});
  }
  update(dt:number,view?:RoomVisibility) {
    this.clock+=dt;
    this.plants.forEach((p,i)=>p.update(this.clock+.61*i,view));
    for (let i=this.bursts.length-1;i>=0;i--) {
      const burst=this.bursts[i];
      burst.frame+=24*dt;
      if (burst.frame>180) {
        burst.root.dispose();
        this.bursts.splice(i,1);
      } else {
        const visible=view?.visible(burst.root.position,greenhouseConfig.fruit.radius+2) ?? true;
        if (burst.root.isEnabled()!==visible) burst.root.setEnabled(visible);
        if (visible) for (const [node,motion] of burst.tracks) pose(node,motion,burst.frame);
      }
    }
  }
  dispose() {
    for (const burst of this.bursts) burst.root.dispose();
    for (const plant of this.plants) plant.dispose();
    this.beds.dispose();
    this.instance.dispose();
    this.flash.dispose();
    this.smoke.dispose();
  }
}
