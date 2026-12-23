import { AbstractMesh, Color3, PBRMaterial, Quaternion, TransformNode, Vector3, type AssetContainer } from '@babylonjs/core';
import { pose, type Motion } from '../../../shared/models/BakedMotion';
import { seatPanelButton } from '../../../shared/models/seatPanelButton';

type Track={node:TransformNode;motion:Motion};
type Puff={node:AbstractMesh;motion:Motion & {opacity:number[]}};
const faultRed=Color3.FromHexString('#ff3528').toLinearSpace();

export class CryoVisual {
  private readonly instance;
  private readonly anchors:Record<string,number[]>;
  private readonly pump:Track;
  private readonly locks:Track[]=[];
  private readonly steam:Puff[]=[];
  private readonly dispenser:Track[]=[];
  private readonly spill:TransformNode;
  private readonly lights=new Map<PBRMaterial,{color:Color3;indicator:boolean}>();
  private mode?:'active'|'idle'|'broken';
  private frame=0;
  private clock=0;
  private locksDirty=false;

  constructor(asset:AssetContainer,private readonly origin:Vector3) {
    this.instance=asset.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
    const root=this.instance.rootNodes[0] as TransformNode;
    root.rotationQuaternion=Quaternion.Identity();
    root.scaling.setAll(1);
    root.position.copyFrom(origin);
    const sources=[...asset.meshes,...asset.transformNodes];
    this.anchors=sources.find(n=>n.name==='Hull')!.metadata.gltf.extras;
    const nodes=new Map(root.getChildren().map(n=>[n.name,n as TransformNode]));
    this.spill=nodes.get('Spill')!;
    this.pump={node:nodes.get('Pump')!,motion:sources.find(n=>n.name==='Pump')!.metadata.gltf.extras};
    nodes.get('Diagnostics')!.parent=this.pump.node;
    for (const source of sources) {
      const motion=source.metadata?.gltf?.extras;
      if (!motion?.poses) continue;
      const node=nodes.get(source.name)!;
      if (source.name.startsWith('Lock')) {
        node.parent=this.pump.node;
        this.locks.push({node,motion});
      } else if (motion.opacity) this.steam.push({node:node as AbstractMesh,motion});
      else if (source.name.startsWith('FrostCola')) this.dispenser.push({node,motion});
    }
    const local=new Map<PBRMaterial,PBRMaterial>();
    for (const mesh of root.getChildMeshes()) {
      mesh.isPickable=false;
      const mat=mesh.material;
      if (!(mat instanceof PBRMaterial)) continue;
      mat.unlit=true;
      mat.backFaceCulling=false;
      if (mat.name==='Cryo • active plasma' || mat.name==='Cryo • coolant') {
        if (!local.has(mat)) {
          const clone=mat.clone(mat.name+' local',false);
          local.set(mat,clone);
          this.lights.set(clone,{color:mat.albedoColor.clone(),indicator:mat.name==='Cryo • active plasma'});
        }
        mesh.material=local.get(mat)!;
      }
    }
    this.soda(0);
    seatPanelButton(nodes.get('FrostCola_Button')!,nodes.get('Hull')!);
    this.update(0,'idle');
  }

  anchor(key:string) { return this.origin.add(Vector3.FromArray(this.anchors[key])); }

  soda(seconds:number) {
    for (const {node,motion} of this.dispenser) pose(node,motion,1+24*seconds);
  }

  update(dt:number,mode:'active'|'idle'|'broken',visible=true) {
    const active=mode==='active',broken=mode==='broken';
    if (mode!==this.mode) {
      this.frame=broken ? 143 : this.mode==='broken' ? 179 : 192;
      this.mode=mode;
      this.spill.setEnabled(active);
      for (const [material,{color,indicator}] of this.lights) {
        if(broken && indicator)material.albedoColor.copyFrom(faultRed);
        else color.scaleToRef(active ? 1 : broken ? .075 : .46,material.albedoColor);
      }
      if (!active) {
        pose(this.pump.node,this.pump.motion,143);
        for (const puff of this.steam) puff.node.setEnabled(false);
      }
      this.clock=0;
      this.locksDirty=true;
    }
    if (active) this.clock=(this.clock+dt*24)%64;
    const end=broken ? 178 : 192;
    if (this.frame<end) {
      this.frame=Math.min(end,this.frame+dt*24);
      this.locksDirty=true;
    }
    if (!visible) return;
    if (active) {
      const f=57+this.clock;
      pose(this.pump.node,this.pump.motion,f);
      for (const {node,motion} of this.steam) {
        pose(node,motion,f);
        node.visibility=motion.opacity[Math.floor(f)-motion.start];
      }
    }
    if (this.locksDirty) {
      for (const {node,motion} of this.locks) pose(node,motion,this.frame);
      this.locksDirty=false;
    }
  }

  dispose() {
    this.instance.dispose();
    for (const material of this.lights.keys()) material.dispose();
  }
}
