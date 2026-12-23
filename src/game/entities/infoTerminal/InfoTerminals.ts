import {Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type AssetContainer, type Ray, type Scene} from '@babylonjs/core';
import {languageSettings} from '../../data/settings/LanguageSettings';
import type {RoomLayout} from '../../levels/layout/RoomLayout';
import {doorHeight,doorWidth} from '../../levels/layout/workshopLayout';
import type {RoomKind} from '../../systems/contracts/config';
import type {Aiming} from '../../systems/interaction/Aiming';
import {terminalConfig as cfg} from './config';

export type InfoRoom=RoomKind|'core';

export class InfoTerminals {
  private readonly panels:{kind:InfoRoom;target:Vector3;root:TransformNode}[]=[];
  private readonly lamps=new Map<string,StandardMaterial>();
  requested?:InfoRoom;
  constructor(private readonly scene:Scene,private readonly asset:AssetContainer,private readonly layout:RoomLayout,
    private readonly aiming:Aiming,
    private locked?:RoomKind){
    for(const [id] of layout.entries)this.add(id);
  }
  attach(kind:RoomKind){
    this.locked=kind;
    this.add(kind);
  }
  private add(id:string){
    const {scene,asset,layout}=this,room=layout.level.rooms[id];
    const core=id==='core';
    if(!core && !room.module)return;
    const kind=core?'core':room.module!.kind as RoomKind;
    const center=layout.center(id),wall=center.z+(core?1:-1)*layout.radius(id);
    const root=new TransformNode('Information • '+id,scene);
    root.position.set(center.x+(core?cfg.reactorOffsetMeters:doorWidth/2),
      center.y+cfg.heightMeters,wall-(core?cfg.reactorInsetMeters:cfg.beforeDoorMeters));
    root.rotation.y=core?Math.PI:-Math.PI/2;
    for(const node of asset.instantiateModelsToScene(n=>id+'-'+n,false).rootNodes){
      node.parent=root;
      for(const mesh of node.getChildMeshes())mesh.isPickable=false;
    }
    const target=root.position.add(core?new Vector3(0,0,-cfg.faceMeters):new Vector3(-cfg.faceMeters,0,0));
    this.panels.push({kind,target,root});
    if(core)return;
    const led=MeshBuilder.CreateBox('Module status '+id,{width:cfg.lampWidthMeters,
      height:cfg.lampHeightMeters,depth:cfg.lampDepthMeters},scene);
    led.parent=root;
    led.rotation.y=Math.PI/2;
    led.position.set(cfg.beforeDoorMeters-cfg.lampInsetMeters,
      doorHeight-cfg.heightMeters-cfg.lampHeightMeters/2,doorWidth/2);
    led.isPickable=false;
    const light=new StandardMaterial('Entrance '+id,scene);
    light.disableLighting=true;
    light.emissiveColor=Color3.FromHexString('#36ffd0');
    led.material=light;
    this.lamps.set(id,light);
  }
  update(seconds:number){
    if(this.locked)this.lamps.get(this.locked)?.emissiveColor.set(.72+.28*Math.cos(seconds*2*Math.PI*cfg.pulseHz),.035,.015);
  }
  unlock(){
    if(this.locked)this.lamps.get(this.locked)?.emissiveColor.set(.12,1,.46);
    this.locked=undefined;
  }
  private find(ray:Ray){
    return this.panels.find(p=>p.kind!==this.locked &&
      Vector3.DistanceSquared(p.target,ray.origin)<=cfg.reachMeters**2 && this.aiming.at(ray,p.target,cfg.aimRadiusMeters));
  }
  action(ray:Ray){
    const panel=this.find(ray);
    if(panel)return {e:'station' as const,ePosition:panel.target,eLabel:languageSettings.language==='ru'?'О модуле':'Module guide'};
  }
  interact(ray:Ray){
    this.requested=this.find(ray)?.kind;
    return !!this.requested;
  }
  dispose(){
    for(const p of this.panels)p.root.dispose();
    for(const lamp of this.lamps.values())lamp.dispose();
  }
}
