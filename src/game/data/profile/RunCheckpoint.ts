import type { GalaxyState } from '../../systems/galaxy/GalaxyTravel';
import type { RoomKind } from '../../systems/contracts/config';
import type { WaveBuff } from '../../systems/buffs/BuffSystem';
import { RunProfile, type RunProfileData } from './RunProfile';
import { browserStorage, type SaveStorage } from './SaveStorage';

export type Point3 = [number,number,number];
export type TurretState = { hp:number; level:number; ammo:number };
export type RoomState = {
  turrets?:(TurretState & {slot:number})[];
  health?:number;
  walls?:{slot:number;hp:number}[];
  wallKits?:(Point3|null)[];
  beds?:{age:number;hp:number}[];
  pumpkins?:number;
  burger?:{layers:string[];made:boolean};
  burgerOrder?:string[];
  played?:boolean;
  toys?:{kind:string;position:Point3}[];
};

export interface ShipState {
  wallet:RunProfileData;
  hp:number;
  core:number;
  buffs:WaveBuff[];
  // Fixed reactor, legacy world saves and sandbox replay. Attached modules own their sockets.
  turrets:(TurretState & {position:Point3})[];
  doors:number[][][];
  rooms:Record<string,RoomState>;
  debris:Point3[];
  vacuum:number;
  cargo:number;
  coins:Point3[];
  crates:(Point3|null)[];
  kit?:Point3|null;
}

export interface RunCheckpoint {
  version:1;
  recovery?:import('../../systems/moduleRecovery/ModuleRecovery').RecoveryState;
  quests?:import('../../systems/quests/QuestSystem').QuestState;
  galaxy:GalaxyState;
  cleared:string[];
  modules:RoomKind[];
  rewards:Record<string,RoomKind>;
  escapes:number;
  ship:ShipState;
}

const key='kubotseh-campaign-v1';
export { key as runKey };

// Only safe snapshots live here. Leaving the page during a contract never writes the live scene.
export class RunRepository {
  constructor(private readonly storage:SaveStorage=browserStorage){}
  private temporary=false;
  private memory:string|null=null;
  get sessionOnly(){return this.temporary;}

  private read(){
    if(!this.temporary){
      try{this.memory=this.storage.getItem(key);}
      catch{this.temporary=true;}
    }
    return this.memory;
  }
  load():RunCheckpoint|undefined {
    const raw=this.read();
    if(raw===null)return;
    return RunRepository.parse(raw);
  }
  static parse(raw:string):RunCheckpoint {
    const data=JSON.parse(raw) as RunCheckpoint;
    if(data?.version!==1 || !RunProfile.deserialize(data.ship?.wallet) ||
       !(data.ship.hp>0 && data.ship.core>0) || !Array.isArray(data.modules) ||
       !Array.isArray(data.cleared) || !Number.isSafeInteger(data.escapes) || data.escapes<0 ||
       ![data.ship.turrets,data.ship.doors,data.ship.buffs,data.ship.debris,data.ship.coins,data.ship.crates].every(Array.isArray) ||
       !data.ship.rooms || !data.rewards ||
       !data.cleared.includes(data.galaxy.location)) throw new Error('Unsupported or invalid run');
    // Older sectors offered several rooms. A claimed reward uses up this sector's allowance.
    const offers=Object.keys(data.rewards);
    if(offers.length>1){
      const keep=offers.find(name=>data.cleared.includes(name)) ?? offers[0];
      data.rewards={[keep]:data.rewards[keep]};
      data.galaxy.nodes=data.galaxy.nodes.map(node=>node.kind==='planet'
        ? {...node,module:node.name===keep} : node);
    }
    return data;
  }
  private write(next:string|null){
    // A newer client may have upgraded this key in another tab.
    if(!this.temporary){
      try{
        const previous=this.storage.getItem(key);
        if(previous!==null && JSON.parse(previous)?.version!==1)this.temporary=true;
        else if(next===null)this.storage.removeItem(key);
        else this.storage.setItem(key,next);
      }catch{this.temporary=true;}
    }
    this.memory=next;
  }
  save(data:RunCheckpoint){this.write(JSON.stringify(data));}
  clear(){this.write(null);}
}
