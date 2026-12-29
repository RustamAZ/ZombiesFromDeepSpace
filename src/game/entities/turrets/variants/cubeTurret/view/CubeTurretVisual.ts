import {
  AbstractMesh, Axis, Color3, Material, Mesh, MeshBuilder, MultiMaterial, Node,
  PBRMaterial, Quaternion, Scene, StandardMaterial, TransformNode, Vector3,
  type AnimationGroup
} from '@babylonjs/core';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { addStaticBlocker } from '../../../../../systems/movement/physicalBlocker';
import { cubeTurretConfig } from '../config';
import type { ImportedTurretInstance } from './ImportedTurretAsset';
import { turretRepairPreview } from './TurretRepairPreview';
import type { SceneGlow } from '../../../../../shared/rendering/SceneGlow';

type Clip='Turret_Idle'|'Turret_Antenna_Blink'|'Turret_Attack'|'Turret_Boost'|'Turret_Death'|'Turret_Respawn';
type Part={
  node:TransformNode; parent:Node|null; position:Vector3; rotation:Vector3;
  quaternion:Quaternion|null; scaling:Vector3; proxy?:Mesh; body?:PhysicsAggregate;
};
const partNames=[
  'Antenna','Armor_Front','Armor_FrontCorner_L_Lower','Armor_FrontCorner_L_Upper',
  'Armor_FrontCorner_R_Lower','Armor_FrontCorner_R_Upper','Armor_Left_Lower',
  'Armor_Left_Upper','Armor_Rear','Armor_Right_Lower','Armor_Right_Upper','Armor_Top'
] as const;
const clipNames:readonly Clip[]=[
  'Turret_Idle','Turret_Antenna_Blink','Turret_Attack','Turret_Boost','Turret_Death','Turret_Respawn'
];
const controlNames=[
  'Turret_Base_Boost_Pivot','Turret_Mount_Boost_Pivot','Turret_Head_Boost_Pivot',
  'Turret_Base_Respawn_Pivot','Turret_Mount_Respawn_Pivot','Turret_Head_Respawn_Pivot',
  'Turret_Head_Death_Pivot','Turret_Head_Attack_Pivot','Turret_Head_Idle_Pivot','Barrel_Pivot'
] as const;
const respawnControlNames=[
  'Turret_Base_Respawn_Pivot','Turret_Mount_Respawn_Pivot','Turret_Head_Respawn_Pivot'
] as const;
const boostControlNames=[
  'Turret_Base_Boost_Pivot','Turret_Mount_Boost_Pivot','Turret_Head_Boost_Pivot'
] as const;
const attackControlNames=['Turret_Head_Attack_Pivot','Barrel_Pivot'] as const;
const respawnPulses:readonly (readonly [number,number])[]=[
  [1,0],[20,1.4],[22,0],[25,2.8],[27,0],[30,4.7],
  [32,0],[35,7],[37,0],[40,7]
];
const colors={
  'Teal #11CDBF':'#11CDBF','Cream #FEEDD5':'#FEEDD5',
  'Technical #61667B':'#61667B','Dark #24313D':'#24313D',
  'Emissive Orange #F99C0C':'#F99C0C'
} as const;
const orange=Color3.FromHexString('#F99C0C').toLinearSpace(true);
const unlit=Color3.FromHexString('#24313D').toLinearSpace(true);
const wrap=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle));
type Detail='full'|'hidden';

export class CubeTurretVisual {
  readonly root:TransformNode;
  readonly head:TransformNode;
  readonly muzzle:TransformNode;
  private readonly yawNode:TransformNode;
  private readonly beacon:TransformNode;
  private readonly beaconScale:Vector3;
  private readonly meshes:Mesh[];
  private readonly clips=new Map<Clip,AnimationGroup>();
  private readonly controls=new Map<string,Part>();
  private readonly parts:Part[]=[];
  private readonly indicatorMaterials:Material[]=[];
  private readonly blocker:PhysicsAggregate;
  private readonly yawNeutral:Quaternion;
  private readonly yawOffset:number;
  private readonly yawSign:number;
  private readonly headRestPosition:Vector3;
  private logicalYaw=NaN;
  private yawDirty=false;
  private showingRespawn = false;
  private boostTime=-1;
  private deathTime=-1;
  private dead=false;
  private boostAfterRespawn=false;
  private detail:Detail='full';
  private indicatorPower=NaN;
  private attackActive=false;
  private preview?:ReturnType<typeof turretRepairPreview>;

  constructor(private readonly scene:Scene,position:Vector3,yaw:number,
    glow:SceneGlow,private readonly instance:ImportedTurretInstance,baseYawRadians=0) {
    this.root=new TransformNode('automatic-turret',scene);
    this.root.position.copyFrom(position);
    const content=new TransformNode('automatic-turret-content',scene);
    content.parent=this.root;
    content.rotation.y=baseYawRadians;
    for(const node of instance.roots) node.parent=content;
    const nodes=[...new Set(instance.roots.flatMap(node=>[node,...node.getDescendants(false)]))];
    const find=(name:string):TransformNode=>{
      const node=nodes.find(item=>item.name===`${instance.prefix}${name}` || item.name===name);
      if(!(node instanceof TransformNode))throw new Error(`Turret GLB is missing ${name}`);
      return node;
    };
    this.yawNode=find('Turret_Yaw');
    this.head=find('Turret_Head_Pivot');
    this.muzzle=find('Muzzle_Origin');
    this.beacon=find('Antenna_Beacon');
    // The assembled pose is the rest pose, regardless of the frame used to export the GLB.
    for(const name of respawnControlNames) {
      const pivot=find(name);
      pivot.position.setAll(0);
      pivot.rotationQuaternion=Quaternion.Identity();
    }
    this.beaconScale=this.beacon.scaling.clone();
    this.headRestPosition=this.head.position.clone();
    for(const name of controlNames)this.controls.set(name,this.snapshot(find(name)));
    for(const name of partNames)this.parts.push(this.snapshot(find(name)));
    for(const name of clipNames) {
      const group=instance.animations.find(item=>item.name===name || item.name.endsWith(name));
      if(!group)throw new Error(`Turret GLB is missing animation ${name}`);
      group.stop();
      this.clips.set(name,group);
    }
    this.meshes=nodes.filter((node):node is Mesh=>node instanceof Mesh);
    const copies=new Map<Material,Material>();
    const copyMaterial=(source:Material):Material=>{
      const existing=copies.get(source);
      if(existing)return existing;
      let copy:Material;
      if(source instanceof MultiMaterial) {
        const multi=new MultiMaterial(`${instance.prefix}${source.name}`,scene);
        copies.set(source,multi);
        multi.subMaterials=source.subMaterials.map(sub=>sub ? copyMaterial(sub) : null);
        copy=multi;
      } else {
        const cloned=source.clone(`${instance.prefix}${source.name}`);
        if(!cloned)throw new Error(`Could not clone turret material ${source.name}`);
        copy=cloned;
        copies.set(source,copy);
      }
      return copy;
    };
    const materials=new Set<Material>();
    for(const mesh of this.meshes) {
      mesh.isPickable=false;
      mesh.checkCollisions=false;
      if(mesh.material)mesh.material=copyMaterial(mesh.material);
      const material=mesh.material;
      for(const part of material instanceof MultiMaterial ? material.subMaterials : [material])
        if(part)materials.add(part);
    }
    for(const material of materials) {
      const entry=Object.entries(colors).find(([name])=>material.name.includes(name));
      if(!entry)continue;
      const color=Color3.FromHexString(entry[1]).toLinearSpace(true);
      if(material instanceof PBRMaterial) {
        material.albedoColor.copyFrom(color);
        material.directIntensity=0.72;
      } else if(material instanceof StandardMaterial)material.diffuseColor.copyFrom(color);
      if(material.name.includes('Emissive Orange #F99C0C')) {
        this.indicatorMaterials.push(material);
        glow.addIndicator(material);
      }
    }
    if(!this.indicatorMaterials.length)throw new Error('Turret GLB has no indicator material');
    this.blocker=addStaticBlocker(this.root,'turret-blocker',
      new Vector3(cubeTurretConfig.footprint,1.05,cubeTurretConfig.footprint),0.525);

    this.yawNeutral=this.yawNode.rotationQuaternion?.clone() ?? Quaternion.FromEulerVector(this.yawNode.rotation);
    this.yawNode.rotationQuaternion=this.yawNeutral.clone();
    this.yawOffset=this.frontAngle();
    this.yawNode.rotationQuaternion=this.yawNeutral.multiply(Quaternion.RotationAxis(Axis.Y,0.1));
    this.yawSign=Math.sign(wrap(this.frontAngle()-this.yawOffset)) || 1;
    this.yawNode.rotationQuaternion=this.yawNeutral.clone();
    this.setYaw(yaw);
    this.setIndicatorPower(7);
    this.startIdle();
  }

  setRepairPreview(show:boolean):void {
    const visible=show && this.detail==='full' && !this.showingRespawn;
    if(visible && !this.preview)
      this.preview=turretRepairPreview(this.instance.repairModel(),this.instance.roots[0],this.head);
    this.preview?.(visible);
  }
  setDetail(detail:Detail):void {
    if(this.detail===detail)return;
    this.detail=detail;
    if(detail!=='hidden')this.applyYaw();
    const full=detail==='full';
    for(const mesh of this.meshes)mesh.isVisible=full;
    if(full) {
      if(!this.dead && !this.showingRespawn)this.startIdle();
    } else {
      this.clip('Turret_Idle').stop();
      this.clip('Turret_Antenna_Blink').stop();
      this.clip('Turret_Attack').stop();
      this.resetControls(['Turret_Head_Idle_Pivot']);
      this.beacon.scaling.copyFrom(this.beaconScale);
      if(this.attackActive) {
        this.resetControls(attackControlNames);
        this.attackActive=false;
      }
    }
  }
  getYaw():number { return this.logicalYaw; }
  setYaw(yaw:number):void {
    if(Math.abs(yaw-this.logicalYaw)<0.00001)return;
    this.logicalYaw=yaw;
    this.yawDirty=true;
    if(this.detail!=='hidden')this.applyYaw();
  }
  getMuzzlePosition():Vector3 {
    this.applyYaw();
    this.muzzle.computeWorldMatrix(true);
    return this.muzzle.getAbsolutePosition();
  }
  private applyYaw():void {
    if(!this.yawDirty)return;
    this.yawNode.rotationQuaternion=this.yawNeutral.multiply(
      Quaternion.RotationAxis(Axis.Y,wrap(this.logicalYaw-this.yawOffset)*this.yawSign));
    this.yawDirty=false;
  }
  getFireDirection():Vector3 {
    this.applyYaw();
    this.head.computeWorldMatrix(true);
    this.muzzle.computeWorldMatrix(true);
    return this.muzzle.getAbsolutePosition().subtract(this.head.getAbsolutePosition()).normalize();
  }
  setHeadSize(scale:number,height:number):void {
    this.head.scaling.setAll(scale);
    this.head.position.copyFrom(this.headRestPosition);
    this.head.position.y+=height-0.58;
  }
  playAttack():void {
    if(this.dead || this.showingRespawn || this.detail!=='full')return;
    const group=this.clip('Turret_Attack');
    group.stop(); group.start(false);
    this.attackActive=true;
  }
  playBoost():void {
    if(this.dead)return;
    if(this.showingRespawn) { this.boostAfterRespawn=true; return; }
    this.resetControls(boostControlNames);
    const group=this.clip('Turret_Boost');
    group.stop(); group.start(false);
    this.boostTime=0;
  }
  playRespawn(boostAfter=false):void {
    this.dead=false;
    this.stopAll();
    this.boostAfterRespawn=boostAfter;
    this.resetControls(controlNames);
    this.beacon.scaling.copyFrom(this.beaconScale);
    this.setIndicatorPower(0);
    this.clip('Turret_Respawn').start(false);
    this.showingRespawn=true;
  }
  playDeath():void {
    if(this.dead)return;
    this.dead=true;
    this.stopAll();
    this.resetControls(controlNames);
    this.beacon.scaling.copyFrom(this.beaconScale);
    this.clip('Turret_Death').start(false);
    this.deathTime=0;
  }
  restore():void {
    this.setRepairPreview(false);
    this.stopAll();
    this.restoreDetachedParts();
    this.dead=false;
    this.resetControls(controlNames);
    this.beacon.scaling.copyFrom(this.beaconScale);
    this.setIndicatorPower(7);
    this.startIdle();
  }
  detachRandomPart():boolean {
    const available=this.parts.filter(part=>!part.body);
    if(!available.length)return false;
    this.detach(available[Math.floor(Math.random()*available.length)]);
    return true;
  }

  update(dt:number, assemblyElapsed: number | undefined, assemblyDuration: number):void {
    if(assemblyElapsed !== undefined) {
      const frame=1+assemblyElapsed*24;
      let power=0;
      for(const [at,value] of respawnPulses)if(frame>=at)power=value;
      this.setIndicatorPower(power);
      if(assemblyElapsed >= assemblyDuration) {
        this.clip('Turret_Respawn').stop();
        this.resetControls(controlNames);
        this.showingRespawn=false;
        this.setIndicatorPower(7);
        this.startIdle();
        if(this.boostAfterRespawn) {
          this.boostAfterRespawn=false;
          this.playBoost();
        }
      }
    } else if(this.deathTime>=0) {
      this.deathTime+=dt;
      this.setIndicatorPower(this.deathTime<5/24 ? 7 : this.deathTime<8/24 ? 3.5 : 0);
      if(this.deathTime>=22/24)this.deathTime=-1;
    } else if(this.boostTime>=0) {
      this.boostTime+=dt;
      const frame=1+this.boostTime*24;
      this.setIndicatorPower([4,5,9,10,14,15].some(at=>frame>=at && frame<at+1) ? 0 : 7);
      if(frame>=25) {
        this.clip('Turret_Boost').stop();
        this.resetControls(boostControlNames);
        this.boostTime=-1;
        this.setIndicatorPower(7);
      }
    }
    if(this.attackActive && !this.clip('Turret_Attack').isPlaying) {
      this.resetControls(attackControlNames);
      this.attackActive=false;
    }
  }

  dispose():void {
    this.stopAll();
    this.restoreDetachedParts();
    for(const group of this.instance.animations)group.dispose();
    for(const skeleton of this.instance.skeletons)skeleton.dispose();
    this.blocker.dispose();
    this.root.dispose(false,true);
  }

  private snapshot(node:TransformNode):Part {
    return {node,parent:node.parent,position:node.position.clone(),rotation:node.rotation.clone(),
      quaternion:node.rotationQuaternion?.clone() ?? null,scaling:node.scaling.clone()};
  }
  private clip(name:Clip):AnimationGroup { return this.clips.get(name)!; }
  private frontAngle():number {
    this.head.computeWorldMatrix(true);
    this.muzzle.computeWorldMatrix(true);
    const direction=this.muzzle.getAbsolutePosition().subtract(this.head.getAbsolutePosition());
    return Math.atan2(direction.x,direction.z);
  }
  private startIdle():void {
    if(this.dead || this.detail!=='full')return;
    this.clip('Turret_Idle').start(true);
    this.clip('Turret_Antenna_Blink').start(true);
  }
  private stopAll():void {
    for(const group of this.clips.values())group.stop();
    this.attackActive=false;
    this.showingRespawn=false;
    this.boostTime=this.deathTime=-1;
  }
  private resetControls(names:readonly string[]):void {
    for(const name of names) {
      const rest=this.controls.get(name)!;
      rest.node.position.copyFrom(rest.position);
      rest.node.rotation.copyFrom(rest.rotation);
      rest.node.rotationQuaternion=rest.quaternion?.clone() ?? null;
      rest.node.scaling.copyFrom(rest.scaling);
    }
  }
  private setIndicatorPower(power:number):void {
    if(power===this.indicatorPower)return;
    this.indicatorPower=power;
    for(const material of this.indicatorMaterials) {
      if(material instanceof PBRMaterial) {
        material.albedoColor.copyFrom(power>0 ? orange : unlit);
        material.emissiveColor.copyFrom(orange);
        material.emissiveIntensity=power*0.35;
      } else if(material instanceof StandardMaterial) {
        material.diffuseColor.copyFrom(power>0 ? orange : unlit);
        material.emissiveColor.copyFrom(orange.scale(power*0.35));
      }
    }
  }
  private detach(part:Part):void {
    const node=part.node;
    const meshes=[...(node instanceof AbstractMesh ? [node] : []),...node.getChildMeshes(false)]
      .filter(mesh=>this.meshes.includes(mesh as Mesh));
    if(!meshes.length)return;
    const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
    for(const mesh of meshes) {
      mesh.computeWorldMatrix(true);
      const box=mesh.getBoundingInfo().boundingBox;
      min.minimizeInPlace(box.minimumWorld);
      max.maximizeInPlace(box.maximumWorld);
    }
    const size=max.subtract(min);
    const proxy=MeshBuilder.CreateBox('turret-detached-part-body',{
      width:Math.max(0.05,size.x),height:Math.max(0.05,size.y),depth:Math.max(0.05,size.z)
    },this.scene);
    proxy.position.copyFrom(min.add(max).scale(0.5));
    proxy.isVisible=false;
    proxy.isPickable=false;
    proxy.checkCollisions=false;

    node.setParent(proxy,true);
    const body=new PhysicsAggregate(proxy,PhysicsShapeType.BOX,
      {mass:0.45,friction:0.55,restitution:0.12},this.scene);
    const away=proxy.position.subtract(this.root.position);
    away.y=0;
    if(away.lengthSquared()<0.001)away.set(Math.random()-0.5,0,Math.random()-0.5);
    away.normalize();
    body.body.setLinearVelocity(new Vector3(away.x*1.8+(Math.random()-0.5)*0.5,
      1.5+Math.random()*0.7,away.z*1.8+(Math.random()-0.5)*0.5));
    body.body.setAngularVelocity(new Vector3((Math.random()-0.5)*8,
      (Math.random()-0.5)*8,(Math.random()-0.5)*8));
    part.proxy=proxy;
    part.body=body;
  }
  private restoreDetachedParts():void {
    for(const part of this.parts) {
      if(!part.proxy)continue;
      part.body?.dispose();
      part.node.parent=part.parent;
      part.node.position.copyFrom(part.position);
      part.node.rotation.copyFrom(part.rotation);
      part.node.rotationQuaternion=part.quaternion?.clone() ?? null;
      part.node.scaling.copyFrom(part.scaling);
      part.proxy.dispose(false,false);
      part.proxy=undefined;
      part.body=undefined;
    }
  }
}
