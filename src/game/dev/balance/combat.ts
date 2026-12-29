import type { Workshop } from '../../scenes/workshop/Workshop';
import type { PlayerCharacter } from '../../entities/player/PlayerCharacter';
import type { Turret } from '../../entities/turrets/Turret';
import type { ZombieActor } from '../../entities/enemies/ZombieActor';
import { listenCombat, type CombatSignal } from '../../shared/combatProbe';
import { Journal, type Attempt } from './journal';
import type { Outcome } from './summary';

const point=({x,y,z}:{x:number;y:number;z:number})=>[x,y,z];
const passage={passageId:'core:boarding',bodyType:'walker',side:'ship'};
type Baselines={contractStart?:string;combatStart?:string};

export class CombatRecording {
  private readonly ids=new WeakMap<object,string>();
  private readonly hp=new Map<string,number>();
  private readonly active=new Set<string>();
  private readonly projectileIds=new WeakMap<object,number>();
  private shotNumber=0;
  private impactId?:number;
  idOf(enemy:object){return this.ids.get(enemy);}
  private readonly carried=new Set<string>();
  private readonly crossed=new Set<string>();
  private acting:string|null=null;
  private next=0;
  private crates=0;
  private coins=0;
  private transactions=0;
  private pendingLoad?:{turretId:string;before:number;after:number;delta:number};
  private stop=()=>{};
  private ended=false;
  constructor(private readonly world:Workshop,private readonly player:PlayerCharacter,
    private readonly log:Journal,private readonly baseline:Baselines,
    private readonly onEnd:(record:Attempt)=>void){}

  start(){
    this.ids.set(this.player,'player');
    this.ids.set(this.world.core,'core');
    this.log.change('preparation');
    try{this.snapshot('contractStart');}catch{this.log.droppedEvent();}
    this.stop=listenCombat(this.receive,this.log.droppedEvent);
  }

  private turretId(t:Turret){
    const pads=this.world.layout.level.rooms.core.turretPads!.positions;
    const slot=pads.findIndex(([x,,z])=>Math.hypot(t.position.x-x,t.position.z-z)<.05);
    const id='core:turret:'+slot;
    this.ids.set(t,id);
    if(!this.hp.has(id))this.hp.set(id,t.health);
    return id;
  }

  private snapshot(stage:Parameters<Journal['snapshot']>[0]){
    const {world,player,log}=this;
    const ship=world.snapshot(player.health);
    this.hp.set('player',player.health);
    this.hp.set('core',world.core.health);
    const turrets=world.placedTurrets.map((t,i)=>{
      const turretId=this.turretId(t);
      return {...ship.turrets[i],turretId,slot:Number(turretId.split(':').at(-1)),
        maxHealth:t.maxHealth,maxAmmo:t.maxAmmo,destroyed:t.isDestroyed};
    });
    const doors=world.placedDoors.map((d,i)=>({...passage,state:d.state,passable:d.passage.passable,
      damaged:d.isDamaged,removed:ship.doors[i]}));
    const state={...ship,doors,turrets,modules:['core'],maxHp:player.maxHealth,coreMaxHp:world.core.maxHealth,
      delivery:world.layout.level.campaign?.quests.current??null,held:world.carry.item?.type??null,
      playerPosition:point(player.feet),...(player.camera ? {rotation:point(player.camera.rotation)} : {}),equipment:player.equipment.selectedId};
    log.snapshot(stage,state);
    if(stage==='contractStart'||stage==='combatStart'){
      // Compare resources, not camera pose, airborne debris or sub-centimetre physics drift.
      const key=stage==='contractStart'?JSON.stringify(state):JSON.stringify({
        coins:ship.wallet.coins,turrets,doors,kit:ship.kit,held:state.held,
        crates:ship.crates.map(p=>p?.map(v=>Math.round(v*10))??null)
      });
      this.baseline[stage]??=key;
      if(this.baseline[stage]!==key)log.issues.push(stage+':different from first attempt');
      if(stage==='contractStart' && (state.hp!==100 || state.core!==300 || ship.wallet.coins!==10 ||
        state.buffs.length || state.delivery || state.crates.length || state.held || turrets.length!==1 ||
        turrets[0].slot!==3 || turrets[0].level!==1 || turrets[0].ammo!==50 || turrets[0].hp!==turrets[0].maxHealth ||
        doors.length!==1 || doors[0].damaged || doors[0].passable || doors[0].state!=='closed'))
        log.issues.push('invalid control ship');
    }
  }

  private health(target:string,after:number,source:string|null,before=this.hp.get(target)){
    if(before===undefined || before===after)return;
    const reason=after<before?'damage':'heal';
    this.hp.set(target,after);
    this.log.event('hpChanged',{source,target,before,after,...(this.impactId ? {shotId:this.impactId}:{}),reason,effectiveDamage:Math.max(0,before-after),
      room:target.startsWith('enemy:')?this.crossed.has(target)?'core':'boarding':'core',throughGap:null});
  }

  private receive=(s:CombatSignal)=>{
    const {world,log,player}=this;
    switch(s.kind){
      case 'step':log.step(s.dt);break;
      case 'phase':
        log.change(s.phase);
        if(s.phase==='spawning')this.snapshot('combatStart');
        break;
      case 'transportReady':log.event('transportReady');break;
      case 'blocked':{
        const packIndex=log.plan.waves[0].packs.findIndex(p=>this.next<p.end);
        log.wait(s.reason,this.next,packIndex);
        break;
      }
      case 'spawn':{
        log.unblock();
        const unit=s.enemy as ZombieActor;
        const enemyId='enemy:'+s.queueIndex;
        this.ids.set(unit,enemyId);
        this.active.add(enemyId);
        this.next=s.queueIndex+1;
        log.event('spawned',{enemyId,queueIndex:s.queueIndex,packIndex:s.packIndex,enemyKind:s.enemyKind,
          role:unit.assignedRole,elite:!!unit.config.elite,position:point(unit.position),room:'boarding',hp:unit.remainingHp});
        break;
      }
      case 'acting':this.acting=this.ids.get(s.enemy)??null;break;
      case 'acted':{
        const enemyId=this.acting;
        this.acting=null;
        if(!enemyId || this.crossed.has(enemyId) || !this.active.has(enemyId))break;
        const pos=(s.enemy as ZombieActor).position;
        const port=world.layout.boarding!;
        if(port.along(pos)<port.along(world.placedDoors[0].position)){
          this.crossed.add(enemyId);
          log.event('enemyCrossed',{...passage,enemyId,position:point(pos)});
        }
        break;
      }
      case 'fallen':log.event('fallFinished',{enemyId:this.ids.get(s.enemy)!});break;
      case 'doorHit':
      case 'passable':
        log.event(s.kind==='doorHit'?'doorHit':'doorPassable',{...passage,enemyId:this.acting});
        break;
      case 'enemyHit':{
        const enemyId=this.ids.get(s.enemy)!;
        const source=s.source?this.ids.get(s.source)??null:'hammer';
        this.health(enemyId,s.after,source,s.before);
        if(s.after<=0 && this.active.delete(enemyId))log.event('died',{enemyId,source});
        break;
      }
      case 'damage':this.health(this.ids.get(s.target)!,s.after,this.acting);break;
      case 'repair':this.health(this.ids.get(s.target)!,s.after,'repair');break;
      case 'beforeRecovery':this.snapshot(s.kind);break;
      case 'afterRecovery':
        this.health('core',world.core.health,'waveRecovery');
        this.health('player',player.health,'waveRecovery');
        this.snapshot(s.kind);
        break;
      case 'launch':
        if(s.source===player)this.projectileIds.set(s.projectile,this.shotNumber+1);
        break;
      case 'impact':
        // Contact between eye and muzzle happens synchronously before heroShot.
        if(s.source===player)this.impactId=this.projectileIds.get(s.projectile)??this.shotNumber+1;
        break;
      case 'impactEnd':this.impactId=undefined;break;
      case 'heroShot':log.event('shot',{source:'player',shotId:++this.shotNumber});break;
      case 'turret':{
        const installed=this.ids.has(s.turret);
        const turretId=this.ids.get(s.turret)??this.turretId(s.turret as Turret);
        const load={turretId,before:s.after-s.delta,after:s.after,delta:s.delta};
        if(s.source)this.ids.set(s.source,turretId);
        if(s.reason==='shot')log.event('shot',{source:turretId});
        // In the reactor an existing turret can only reload via an adjacent crate.
        if(s.reason==='reload' && installed)this.pendingLoad=load;
        else log.event('ammoChanged',{...load,reason:s.reason==='reload'?'installation':s.reason});
        break;
      }
      case 'crate':{
        const crateId=this.ids.get(s.crate)??'crate:'+(++this.crates);
        this.ids.set(s.crate,crateId);
        if(s.action==='taken')this.carried.add(crateId);
        const turretId=s.turret?this.ids.get(s.turret)??null:null;
        log.event('crateMoved',{crateId,action:s.action,turretId,position:point(s.action==='taken'?player.feet:s.crate.position)});
        if(s.action==='triggered' && this.pendingLoad){
          log.event('ammoChanged',{...this.pendingLoad,reason:'crate',crateId,manual:this.carried.has(crateId)});
          this.pendingLoad=undefined;
        }
        break;
      }
      case 'coin':{
        const coinId='coin:'+(++this.coins);
        this.ids.set(s.coin,coinId);
        log.event('coinDropped',{coinId,amount:s.amount,enemyId:this.acting});
        break;
      }
      case 'pickedUp':
        log.event('coinPickedUp',{coinId:this.ids.get(s.coin)!,transactionId:log.meta.attemptId+'/'+this.transactions});
        break;
      case 'wallet':
        log.event('walletChanged',{transactionId:log.meta.attemptId+'/'+(++this.transactions),
          before:s.after-s.delta,after:s.after,delta:s.delta,reason:s.reason});
        break;
      case 'won':this.finish('won','settled');break;
      case 'lost':this.finish('lost',player.isDead?'player':'core');break;
      case 'escaped':this.finish('escaped','evacuated');break;
    }
  };

  finish(outcome:Outcome,reason:string){
    if(this.ended)return;
    this.ended=true;
    this.stop();
    const {world,log,player}=this;
    const livingIds=world.zombies.enemies.filter(e=>e.state!=='dead').map(e=>this.ids.get(e)!);
    for(const enemyId of this.active){
      if(!livingIds.includes(enemyId))log.event('removedOther',{enemyId});
    }
    try{this.snapshot('contractEnd');}catch{log.droppedEvent();}
    this.onEnd(log.finish(outcome,reason,{livingIds,pending:world.waves.pendingLandings,coins:world.runProfile.coins,
      coreHp:world.core.health,playerHp:player.health}));
  }
}
