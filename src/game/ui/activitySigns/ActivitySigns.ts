import { Color3, Material, StandardMaterial, type Scene, type Vector3 } from '@babylonjs/core';
import type { Workshop } from '../../scenes/workshop/Workshop';
import { roomActivities } from '../../rooms/RoomModule';
import { ActivitySign } from './ActivitySign';
import { makeAtlas, type Artwork } from './artwork';
import { signConfig as cfg } from './visualConfig';

export class ActivitySigns {
  private readonly material:StandardMaterial;
  private readonly pool:ActivitySign[]=[];
  private used=0;

  constructor(scene:Scene,private readonly workshop:Workshop){
    const material=this.material=new StandardMaterial('activity-signs',scene);
    material.disableLighting=true;
    material.emissiveColor=Color3.White();
    material.specularColor=Color3.Black();
    material.diffuseTexture=makeAtlas(scene);
    material.useAlphaFromDiffuseTexture=true;
    material.transparencyMode=Material.MATERIAL_ALPHATEST;
    material.alphaCutOff=.42;
  }

  update(eye:Vector3,roomId:string,time:number){
    const world=this.workshop;
    const bob=Math.sin(time*cfg.bobRadiansPerSecond)*cfg.bobMeters;
    const near=(p:Vector3)=>(eye.x-p.x)**2+(eye.z-p.z)**2<=cfg.rangeMeters**2;
    const facing=(p:Vector3)=>Math.atan2(p.x-eye.x,p.z-eye.z);
    const previous=this.used;
    this.used=0;
    for(const turret of world.placedTurrets){
      const p=turret.position;
      if(!near(p) || world.layout.nearestRoomId(p.x,p.z)!==roomId)continue;
      const height=cfg.turretHeightMeters+bob;
      const scale=Math.min(1,Math.max(.4,Math.hypot(p.x-eye.x,p.z-eye.z)/cfg.turretFullSizeDistanceMeters));
      if(turret.isDestroyed){
        this.place('repair',p,height,time*cfg.spinRadiansPerSecond,scale);
      }else if(!turret.infiniteAmmo && turret.ammo<=0){
        this.place('empty',p,height,facing(p),scale);
      }else{
        const digits=turret.infiniteAmmo?'∞':turret.ammo+'/'+turret.maxAmmo;
        const remaining=turret.infiniteAmmo?1:turret.ammo/turret.maxAmmo;
        const ink=remaining>.3?1:remaining>.1?2:3;
        this.place('ammo',p,height,facing(p),scale,digits,ink);
      }
    }
    for(const door of world.placedDoors){
      if(door.state!=='closed' || !near(door.position) || !door.isDamaged)continue;
      const sign=this.wall('repair',door,eye,door.config.panelHeight+bob);
      // The corridor ceiling starts at the top edge of the door.
      sign.position.y+=world.layout.containingRoom(sign.position)?cfg.aboveDoorMeters:-cfg.belowTunnelCeilingMeters;
    }
    const airlock=world.trashAirlock;
    if(airlock && world.layout.level.trashAirlock?.roomId===roomId && near(airlock.innerDoor.position) && world.hasTrashToEject)
      this.wall('cleanup',airlock.innerDoor,eye,cfg.airlockHeightMeters+bob);
    for(const button of world.placedCleanupButtons){
      if(button.roomId===roomId && near(button.position) && world.waves.canPurchase && world.needsCleaning(roomId))
        this.place('cleanup',button.position,1.45+bob,facing(button.position));
    }
    const room=world.rooms.get(roomId);
    if(room?.activityAnchors && !room.activeControl){
      for(const kind of roomActivities){
        const anchor=room.activityAnchors[kind];
        if(anchor && near(anchor))this.place(kind,anchor,bob,facing(anchor));
      }
    }
    for(let i=this.used;i<previous;i++)this.pool[i].mesh.setEnabled(false);
  }

  private wall(kind:'repair'|'cleanup',door:{position:Vector3;yaw:number},eye:Vector3,height:number){
    const {position:p,yaw}=door;
    const nx=Math.sin(yaw),nz=Math.cos(yaw);
    const side=(eye.x-p.x)*nx+(eye.z-p.z)*nz>0?1:-1;
    const mesh=this.place(kind,p,height,yaw);
    mesh.position.x+=nx*side*cfg.wallOffsetMeters;
    mesh.position.z+=nz*side*cfg.wallOffsetMeters;
    return mesh;
  }

  private place(kind:Artwork,p:Vector3,height:number,yaw:number,scale=1,digits='',ink=0){
    const sign=this.pool[this.used++]??=new ActivitySign(this.material);
    sign.show(kind,digits,ink);
    sign.mesh.position.set(p.x,p.y+height,p.z);
    sign.mesh.rotation.y=yaw;
    sign.mesh.scaling.setAll(scale*(kind==='ammo'?cfg.counterSizeMeters:cfg.iconSizeMeters));
    return sign.mesh;
  }

  dispose(){
    for(const sign of this.pool)sign.mesh.dispose();
    this.material.dispose(false,true);
  }
}
