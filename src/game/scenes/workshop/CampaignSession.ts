import { observe } from '../../shared/combatProbe';
import type { RoomKind } from '../../systems/contracts/config';
import type { Campaign } from '../../systems/run/Campaign';
import type { Workshop } from './Workshop';
import type { PlayerCharacter } from '../../entities/player/PlayerCharacter';
import type { CampaignActions } from '../../ui/navigation/CampaignActions';
import type { Destination } from '../../systems/galaxy/GalaxyTravel';
import { CampaignDialogs } from '../../ui/navigation/CampaignDialogs';

export class CampaignSession implements CampaignActions {
  private readonly dialogs=new CampaignDialogs();
  private initialized=false;
  private unlockFrame?:number;
  get isOpen(){return this.unlockFrame!==undefined || this.dialogs.isOpen;}
  constructor(readonly campaign:Campaign,private readonly world:Workshop,
    private readonly player:PlayerCharacter,private readonly saveProfile:()=>void,
    private readonly pause:()=>void,private readonly resume:()=>void,private readonly reload:(refit?:boolean)=>void,
    private readonly refreshLoadout:()=>void,private readonly rewarded?:()=>Promise<boolean>) {
    const saved=campaign.savedShip;
    if(saved){
      world.restoreState(saved);
      player.setHealthMultiplier(world.buffs.healthMultiplier);
      player.health=Math.min(player.maxHealth,saved.hp);
    }else{
      for(const id of campaign.modules)world.defenses.buildStartingTurrets(id);
    }
  }

  start(){
    this.initialized=true;
    if(!this.campaign.savedShip)this.save();
    this.campaign.releaseSavedShip();
  }
  save(){
    if(this.initialized && this.campaign.safe && !this.world.tutorial)
      this.campaign.checkpoint(this.world.snapshot(this.player.health));
  }
  get tutorialDestination(){
    if(this.world.tutorial?.step!=='navigate')return;
    const {travel}=this.campaign;
    const distance=(n:Destination)=>Math.hypot((n.x-travel.current.x)*1.5,n.y-travel.current.y);
    return travel.system.nodes.filter(n=>n.kind==='planet' && n.name!==this.campaign.quests.state.signal && n.attack?.danger===1 && travel.canJump(n))
      .sort((a,b)=>distance(a)-distance(b))[0];
  }
  fly=(to:Destination,abandonConfirmed=false)=>{
    if(this.campaign.recovery)return;
    const tutorial=this.world.tutorial;
    if(tutorial && to!==this.tutorialDestination)return;
    const ship=this.world.snapshot(this.player.health);
    const waves=this.campaign.jump(to,ship,this.player.maxHealth,abandonConfirmed);
    this.world.delivery?.sync();
    if(to.kind==='exit'){
      this.player.healPoints(ship.hp-this.player.health);
      this.world.core.healPoints(ship.core-this.world.core.health);
    }
    if(!waves)return;
    if(tutorial){
      tutorial.finish();
      this.saveProfile();
    }
    this.world.waves.startContract(waves);
    return waves;
  };
  get transferCount(){return this.world.delivery?.transferCount ?? 0;}
  get shipLayout(){
    const limits=this.world.layout.level.turretLimits;
    return ['core',...this.campaign.modules].map(id=>({
      installed:this.world.defenses.inRoom(id).size,capacity:limits?.[id] ?? 0
    }));
  }
  reorder=(order:readonly RoomKind[])=>{
    if(!this.initialized || this.world.tutorial || !this.campaign.canReorder)return;
    const ship=this.world.snapshot(this.player.health);
    if(!this.campaign.reorder(this.world.layout.level.rooms,order,ship))return;
    // Do not let disposal write the previous scene over the rearranged checkpoint.
    this.initialized=false;
    this.reload(true);
  };
  evacuate=()=>{
    if(this.campaign.escape(this.world.snapshot(this.player.health))){
      observe?.({kind:'escaped'});
      this.reload();
    }
  };
  restart=()=>{
    this.campaign.end();
    this.reload();
  };
  private doubleReward(coins:number){
    const video=this.rewarded;
    if(!video || coins<=0)return;
    let busy=false,paid=false;
    return async ()=>{
      if(!this.initialized || busy || paid)return false;
      busy=true;
      try {
        if(!await video() || !this.initialized)return false;
        paid=true;
        this.world.runProfile.addCoins(coins,'rewarded');
        this.save();
        return true;
      } finally {busy=false;}
    };
  }
  private showUnlock(kind:RoomKind){
    // Stop firing and release pointer lock before moving focus to the guide.
    // Keep the session paused across the frame boundary, including pointerlockchange.
    this.unlockFrame=requestAnimationFrame(()=>{
      this.unlockFrame=undefined;
      if(!this.dialogs.moduleInfo(kind,true,this.resume))this.resume();
    });
    this.pause();
  }
  update(){
    if(this.player.isDead || this.world.core.isDestroyed || this.isOpen)return;
    const {info,recovery}=this.world;
    if(recovery?.complete){
      const kind=this.campaign.finishRecovery();
      if(kind){
        this.world.finishRecovery();
        this.world.defenses.buildStartingTurrets(kind);
        this.save();
        this.saveProfile();
        this.showUnlock(kind);
        return;
      }
    }
    // The final kill already saved the unlocked ship above.
    if(recovery?.checkpointNeeded){
      recovery.checkpointNeeded=false;
      this.save();
    }
    if(info?.requested){
      const kind=info.requested;
      info.requested=undefined;
      if(this.dialogs.moduleInfo(kind,false,this.resume))this.pause();
      return;
    }
    const delivery=this.world.delivery;
    if(delivery?.checkpointNeeded){
      delivery.checkpointNeeded=false;
      this.save();
      if(this.campaign.quests.state.incubatorCompleted)this.saveProfile();
    }
    if(delivery?.pendingBonus){
      const coins=delivery.pendingBonus;
      delivery.pendingBonus=0;
      const bonus=this.doubleReward(coins);
      if(bonus){
        this.dialogs.deliveryReward(coins,this.resume,bonus);
        this.pause();
        return;
      }
    }
    if(delivery?.requestOffer){
      delivery.requestOffer=false;
      const job=this.campaign.quests.current;
      if(job?.phase==='offer' && !this.isOpen){
        this.dialogs.delivery(job,accepted=>{
          if(accepted!==undefined)delivery.decide(accepted);
          this.save();
          this.resume();
        });
        this.pause();
        return;
      }
    }
    if(!this.campaign.active || this.world.waves.status.phase!=='complete')return;
    const result=this.campaign.complete();
    if(!result)return;
    this.world.delivery?.sync();
    this.world.runProfile.addCoins(result.coins,'planet');
    observe?.({kind:'won'});
    this.save();
    this.saveProfile();
    const pending=this.campaign.recovery;
    // Prepare the room behind the reward panel. Resume directly in the click
    // handler so desktop pointer lock still has a user gesture.
    this.dialogs.reward(result,this.resume,pending ? async ()=>{
      await this.world.dockModule(pending);
      if(!this.initialized)return;
      this.refreshLoadout();
      this.save();
    } : undefined,this.doubleReward(result.coins));
    this.pause();
  }
  dispose(){
    if(this.unlockFrame!==undefined)cancelAnimationFrame(this.unlockFrame);
    this.unlockFrame=undefined;
    this.save();
    this.initialized=false;
    this.dialogs.dispose();
  }
}
