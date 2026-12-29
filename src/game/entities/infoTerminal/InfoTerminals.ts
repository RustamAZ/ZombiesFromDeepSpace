import {TransformNode, Vector3, type AssetContainer, type Ray, type Scene} from '@babylonjs/core';
import {languageSettings} from '../../data/settings/LanguageSettings';
import type {RoomLayout} from '../../levels/layout/RoomLayout';
import type {RoomKind} from '../../systems/contracts/config';
import type {Aiming} from '../../systems/interaction/Aiming';
import {terminalConfig as cfg} from './config';

export type InfoRoom=RoomKind|'core';

export class InfoTerminals {
  private readonly panels:{kind:InfoRoom;target:Vector3;root:TransformNode}[]=[];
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
    const center=layout.center(id),facing=core?-1:1;
    const mount=cfg.mounts[kind];
    const root=new TransformNode('Information • '+id,scene);
    root.position.set(center.x-facing*mount.offsetMeters,center.y+cfg.heightMeters,
      center.z-facing*(layout.radius(id)-mount.insetMeters));
    root.rotation.y=core?Math.PI:0;
    root.scaling.setAll(mount.scale);
    for(const node of asset.instantiateModelsToScene(n=>id+'-'+n,false).rootNodes){
      node.parent=root;
      for(const mesh of node.getChildMeshes())mesh.isPickable=false;
    }
    const target=root.position.add(new Vector3(0,0,facing*cfg.faceMeters*mount.scale));
    this.panels.push({kind,target,root});
  }
  unlock(){
    this.locked=undefined;
  }
  private find(ray:Ray){
    return this.panels.find(p=>p.kind!==this.locked && (p.kind==='core'?ray.origin.z<p.target.z:ray.origin.z>p.target.z) &&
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
  }
}
