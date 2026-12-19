import { Vector3 } from '@babylonjs/core';
import type { EquipmentSlotId } from '../../entities/weapons/WeaponSlot';
import type { InteractionActions } from '../../systems/interaction/InteractionActions';
import type { ConstructionShop } from '../../systems/building/ConstructionShop';
import type { AmmoSupply } from '../../entities/ammo/services/AmmoSupply';
import type { TrashAirlock } from '../../entities/airlock/TrashAirlock';
import type { Turret } from '../../entities/turrets/Turret';
import type { WaveCleanup } from '../../systems/cleanup/WaveCleanup';
import type { EnemyWaveController } from '../../systems/waves/EnemyWaveController';
import type { ScenarioContext } from '../scenarios/LevelScenario';
import { SurvivalScenario } from '../scenarios/SurvivalScenario';
import { tutorialRules } from './rules';

export type TutorialStep='intro'|'shop'|'takeKit'|'install'|'prepare'|'fight'|'selectVacuum'|'collect'
  |'open'|'unload'|'close'|'eject'|'buyAmmo'|'takeAmmo'|'deliver'|'buyTurret'|'takeSecond'
  |'installSecond'|'selectHammer'|'repair'|'navigate';

interface TrainingState {
  feet:Vector3;
  slot:EquipmentSlotId;
  shop:ConstructionShop;
  ammo:AmmoSupply;
  turrets:readonly Turret[];
  airlock:TrashAirlock;
  waves:EnemyWaveController;
  cleanup:WaveCleanup;
  carrying:boolean;
  doorDamaged:boolean;
}

// The same scenario continues as normal survival once the first contract starts.
export class TutorialScenario extends SurvivalScenario {
  step:TutorialStep|undefined='intro';
  private introTime=0;
  constructor(private readonly training:ScenarioContext){super(training);}

  get combat(){return this.step==='prepare' || this.step==='fight';}
  get slotPrompt():EquipmentSlotId|undefined{
    if(this.step==='selectVacuum')return 'cleanup';
    if(this.step==='selectHammer')return 'maintenance';
  }
  get lockedSlot():EquipmentSlotId|undefined{
    switch(this.step){
      case undefined:case 'navigate':return;
      case 'selectVacuum':case 'collect':case 'open':case 'unload':case 'close':case 'eject':return 'cleanup';
      case 'buyAmmo':case 'takeAmmo':case 'deliver':case 'buyTurret':case 'takeSecond':case 'installSecond':return 'cleanup';
      case 'selectHammer':case 'repair':return 'maintenance';
      case 'intro':case 'shop':case 'takeKit':case 'install':case 'prepare':case 'fight':return 'primary';
    }
  }
  get canUseItem(){
    // Reaching the cleanup target unlocks the airlock without interrupting suction.
    const vacuuming=this.step==='collect' || this.step==='open' || this.step==='unload';
    return !this.step || this.step==='fight' || vacuuming || this.step==='repair';
  }
  skipIntro(){if(this.step==='intro')this.step='shop';}
  finish(){
    if(this.step!=='navigate')return;
    this.step=undefined;
    this.training.recordCompletion();
  }

  filter(action:InteractionActions):InteractionActions {
    const {e,q,r}=action;
    switch(this.step){
      case undefined:return action;
      case 'takeKit':case 'takeSecond':if(e==='take')return action;break;
      case 'install':case 'installSecond':if(q==='install')return {q,qPosition:action.qPosition};break;
      case 'open':case 'close':if(e===this.step)return action;break;
      case 'unload':if(e==='unload')return action;break;
      case 'eject':if(e==='launch')return action;break;
      case 'buyAmmo':if(e==='buyAmmo')return action;break;
      case 'takeAmmo':if(e==='takeAmmo')return action;break;
      case 'deliver':if(r==='drop')return {r};break;
      case 'buyTurret':if(e==='buy')return action;break;
      case 'navigate':if(e==='navigate')return action;break;
    }
    return {};
  }

  afterBattle(turret:Turret){
    if(turret.isDestroyed)turret.rebuildEmpty();
    turret.emptyAmmo();
    this.step='selectVacuum';
  }
  ejected(){
    if(this.step!=='eject')return;
    this.training.addCoins(tutorialRules.supplyCoins);
    this.step='buyAmmo';
  }
  advance(dt:number,s:TrainingState){
    const first=s.turrets[0];
    switch(this.step){
      case 'intro':case 'shop':
        this.introTime+=dt;
        if(this.introTime>=tutorialRules.introSeconds)this.skipIntro();
        if(Vector3.DistanceSquared(s.feet,s.shop.buttonPosition)<=tutorialRules.dispenserRangeMeters**2){
          s.shop.dispense();
          this.step='takeKit';
        }
        break;
      case 'takeKit':if(s.carrying)this.step='install';break;
      case 'install':
        if(first){
          s.waves.startContract([tutorialRules.wave]);
          this.step='prepare';
        }
        break;
      case 'prepare':if(s.waves.status.phase==='spawning')this.step='fight';break;
      case 'selectVacuum':if(s.slot==='cleanup')this.step='collect';break;
      case 'collect':
        if(s.cleanup.canConfirm)this.step='open';
        break;
      case 'open':if(s.airlock.canLoad)this.step='unload';break;
      case 'unload':
        if(s.airlock.storedCargo>0){
          s.airlock.innerDoor.close();
          this.step='close';
        }
        break;
      case 'close':
        if(s.airlock.ready)this.step='eject';
        else if(s.airlock.canLoad)s.airlock.innerDoor.close();
        break;
      case 'buyAmmo':if(s.ammo.cratePosition)this.step='takeAmmo';break;
      case 'takeAmmo':case 'deliver':
        if(first.ammo>0)this.step='buyTurret';
        else this.step=s.carrying?'deliver':'takeAmmo';
        break;
      case 'buyTurret':if(s.shop.kitPosition)this.step='takeSecond';break;
      case 'takeSecond':if(s.carrying)this.step='installSecond';break;
      case 'installSecond':if(s.turrets.length>=2)this.step='selectHammer';break;
      case 'selectHammer':if(s.slot==='maintenance')this.step='repair';break;
      case 'repair':if(!s.doorDamaged)this.step='navigate';break;
    }
  }
}
