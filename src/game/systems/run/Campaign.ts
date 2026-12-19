import type { PlayerProfile } from '../../data/profile/PlayerProfile';
import { RunRepository, type RunCheckpoint, type ShipState } from '../../data/profile/RunCheckpoint';
import { GalaxyTravel, type Destination } from '../galaxy/GalaxyTravel';
import { contractConfig, roomKinds, type RoomKind } from '../contracts/config';
import { contractWaves } from '../contracts/ContractWaves';
import { galaxyConfig } from '../galaxy/config';
import { coreConfig } from '../../entities/core/config';
import { playerConfig } from '../../entities/player/config';

export class Campaign {
  readonly travel:GalaxyTravel;
  readonly modules:RoomKind[];
  readonly cleared:Set<string>;
  private rewards:Record<string,RoomKind>={};
  private escapes=0;
  private origin?:string;
  private ended=false;
  private earnedXP=0;
  private pendingTrophies?:PlayerProfile['trophies'];
  get trophies(){return this.pendingTrophies ?? this.profile.trophies;}
  setTrophies(slots:readonly (string|null)[],pending:string|null){
    if(this.active)this.pendingTrophies={slots:[...slots],pending};
    else this.profile.setTrophies(slots,pending);
  }
  get sessionOnly(){return this.repo.sessionOnly;}
  private initialShip?:ShipState;
  get savedShip(){return this.initialShip;}
  releaseSavedShip(){this.initialShip=undefined;}
  constructor(private readonly profile:PlayerProfile,private readonly repo:RunRepository,
    saved?:RunCheckpoint, initial?:RoomKind) {
    this.initialShip=saved?.ship;
    this.modules=saved?[...saved.modules]:initial?[initial]:[];
    if (new Set(this.modules).size!==this.modules.length || this.modules.some(k=>!roomKinds.includes(k)) ||
        (initial && !profile.unlockedModules.includes(initial))) throw new Error('Invalid ship modules');
    this.travel=new GalaxyTravel(Math.random,saved?.galaxy,this.modules.length+1);
    this.cleared=new Set(saved?.cleared ?? [this.travel.current.name]);
    if(saved){
      if(Object.values(saved.rewards).some(k=>!roomKinds.includes(k)))throw new Error('Invalid rewards');
      this.escapes=saved.escapes;
      this.rewards={...saved.rewards};
      for(const kind of this.modules)profile.unlockModule(kind);
    }else this.assignModules();
  }
  private assignModules(){
    this.rewards={};
    const available=roomKinds.filter(k=>!this.modules.includes(k));
    for(const node of this.travel.system.nodes){
      if(node.kind!=='planet'|| !node.module || !available.length)continue;
      this.rewards[node.name]=available.splice(node.seed%available.length,1)[0];
    }
  }
  reward(name:string):RoomKind|undefined {return this.rewards[name];}
  get active(){return !!this.origin;}
  get safe(){return !this.active && !this.ended;}
  get canEscape(){return this.active && this.escapes<contractConfig.freeEscapes;}
  checkpoint(ship:ShipState) {
    if(!this.safe || ship.hp<=0 || ship.core<=0)return;
    if(this.pendingTrophies){
      const {slots,pending}=this.pendingTrophies;
      this.profile.setTrophies(slots,pending);
      this.pendingTrophies=undefined;
    }
    this.repo.save({version:1,galaxy:this.travel.snapshot(),modules:this.modules,ship,
      cleared:[...this.cleared],rewards:this.rewards,escapes:this.escapes});
  }
  jump(to:Destination,ship:ShipState,maxHp:number=playerConfig.maxHealth) {
    if(!this.safe || !this.travel.canJump(to))return;
    this.checkpoint(ship);
    const from=this.travel.current;
    if(!this.travel.jump(to,this.modules.length+1))return;
    const planet=this.travel.current;
    if(to.kind==='exit'){
      const restore=(hp:number,max:number)=>Math.min(max,hp+Math.round(max*galaxyConfig.recoveryFraction));
      if(to.bonus==='player')ship.hp=restore(ship.hp,maxHp);
      if(to.bonus==='core')ship.core=restore(ship.core,coreConfig.maxHealth);
      this.cleared.clear();
      this.cleared.add(planet.name);
      this.assignModules();
    }
    if(this.cleared.has(planet.name)){
      this.checkpoint(ship);
      return;
    }
    this.origin=from.name;
    return contractWaves(planet.danger,planet.seed);
  }
  defeatedEnemy(){if(this.active)this.earnedXP+=2;}
  complete() {
    if(!this.active || this.ended)return;
    const {name,reward}=this.travel.current;
    this.origin=undefined;
    this.cleared.add(name);
    this.profile.addExperience(this.earnedXP);
    const xp=this.earnedXP;
    this.earnedXP=0;
    const module=this.reward(name);
    if(module){
      this.profile.unlockModule(module);
      this.modules.push(module);
    }
    return {name,coins:reward,xp,module};
  }
  escape(ship:ShipState){
    if(!this.canEscape || this.ended)return false;
    const home=this.travel.system.nodes.find(n=>n.name===this.origin);
    if(!home || !this.travel.jump(home))return false;
    this.origin=undefined;
    this.earnedXP=0;
    ++this.escapes;
    this.checkpoint(ship);
    return true;
  }
  end(){
    this.ended=true;
    this.repo.clear();
  }
}
