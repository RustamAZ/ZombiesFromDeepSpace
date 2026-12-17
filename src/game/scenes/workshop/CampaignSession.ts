import type { Campaign } from '../../systems/run/Campaign';
import type { Workshop } from './Workshop';
import type { PlayerCharacter } from '../../entities/player/PlayerCharacter';
import type { CampaignActions } from '../../ui/navigation/GalaxyMap';
import type { Destination } from '../../systems/galaxy/GalaxyTravel';
import { CampaignDialogs } from '../../ui/navigation/CampaignDialogs';

export class CampaignSession implements CampaignActions {
  private readonly dialogs=new CampaignDialogs();
  private initialized=false;
  get isOpen(){return this.dialogs.isOpen;}
  constructor(readonly campaign:Campaign,private readonly world:Workshop,
    private readonly player:PlayerCharacter,private readonly saveProfile:()=>void,
    private readonly pause:()=>void,private readonly resume:()=>void,private readonly reload:()=>void) {
    const saved=campaign.savedShip;
    if(saved){
      world.restoreState(saved);
      player.setHealthMultiplier(world.buffs.healthMultiplier);
      player.health=Math.min(player.maxHealth,saved.hp);
    }
  }

  start(){
    this.initialized=true;
    if(!this.campaign.savedShip)this.save();
    this.campaign.releaseSavedShip();
  }
  save(){
    if(this.initialized && this.campaign.safe)
      this.campaign.checkpoint(this.world.snapshot(this.player.health));
  }
  fly=(to:Destination)=>{
    const waves=this.campaign.jump(to,this.world.snapshot(this.player.health));
    if(waves)this.world.waves.startContract(waves);
  };
  evacuate=()=>{
    if(this.campaign.escape(this.world.snapshot(this.player.health)))this.reload();
  };
  restart=()=>{
    this.campaign.end();
    this.reload();
  };
  update(){
    if(!this.campaign.active || this.world.waves.status.phase!=='complete' ||
      this.player.isDead || this.world.core.isDestroyed)return;
    const result=this.campaign.complete();
    if(!result)return;
    this.world.runProfile.addCoins(result.coins);
    this.save();
    this.saveProfile();
    // Only the addition of a physical module requires the ship geometry to be rebuilt.
    this.dialogs.reward(result,result.module ? this.reload : this.resume);
    this.pause();
  }
  dispose(){
    this.save();
    this.initialized=false;
    this.dialogs.dispose();
  }
}
