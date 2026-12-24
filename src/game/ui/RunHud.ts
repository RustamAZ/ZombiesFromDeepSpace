import { TutorialHud } from './TutorialHud';
import { threatLabel } from './navigation/attackLabels';
import { TutorialScenario } from '../levels/tutorial/TutorialScenario';
import type { Vector3 } from '@babylonjs/core';
import type { Core } from '../entities/core/Core';
import type { PlayerCharacter } from '../entities/player/PlayerCharacter';
import type { PlayerProfile } from '../data/profile/PlayerProfile';
import type { RunProfile } from '../data/profile/RunProfile';
import type { EnemyWaveController } from '../systems/waves/EnemyWaveController';
import type { LevelScenario } from '../levels/scenarios/LevelScenario';
import type { BuffSystem } from '../systems/buffs/BuffSystem';
import type { ShopBlock } from '../systems/interaction/InteractionActions';
import { levelTexts } from './levelTexts';
import { assistantConfig } from './config';
import { languageSettings } from '../data/settings/LanguageSettings';
import { hudTexts } from '../data/localization/hudTexts';
import { effectBar,shipAssistant,type Effect } from './components/PlayerNotices';
import { passengerHealth } from './components/PassengerHealth';
import { healthBar } from './components/GameControls';
import { hudLayout,translateHud } from './components/HudLayout';

const drinks={ammo:'ammoSoda',heroDamage:'orangeSoda',speed:'frostCola',health:'cola'} as const;
const drinkKeys=Object.keys(drinks) as (keyof typeof drinks)[];
const english:Record<string,string>={
  [levelTexts.defend]:'Defend the core from zombies.',
  [levelTexts.firstFight]:'Hold off the first wave. Your turret is broken.',
  [levelTexts.restoreStage]:'Restore the turret and door, then clean up debris.',
  [levelTexts.reloadStage]:'Prepare for the final assault.',
  [levelTexts.lastStand]:'Last stand! Hold out as long as you can.',
  [levelTexts.repairDoor]:'Repair and close the door.',
  [levelTexts.rebuild]:'Rebuild the turret.',
  [levelTexts.reload]:'Reload or rebuild the turret.',
  [levelTexts.clean]:'Clear debris from rooms and corridors.'
};

function setText(node:Element,value:string){
  if(node.textContent!==value)node.textContent=value;
}

export class RunHud {
  private readonly events=new AbortController();
  readonly root=hudLayout(document.querySelector('#workshop')!,this.events.signal);
  private readonly player=healthBar('heart','player',0,1);
  private readonly passenger=passengerHealth();
  private readonly core=healthBar('core','core',0,1);
  private readonly coins=this.root.querySelector('.ut-wallet b')!;
  private readonly xp=this.root.querySelector('.ut-wallet span:last-child b')!;
  private readonly wave=this.root.querySelector('.ut-wave-row strong span:last-child')!;
  private readonly enemies=this.root.querySelector<HTMLElement>('.ut-enemies')!;
  private readonly remaining=this.enemies.querySelector('span:last-child')!;
  private readonly timer=this.root.querySelector('.ut-wave b')!;
  private readonly phase=this.root.querySelector('.ut-wave>span span')!;
  private readonly assistant=shipAssistant(()=>this.training ? this.training.skipIntro() : this.nextMessage());
  private training?:TutorialScenario;
  private guide?:TutorialHud;
  private messages:string[]=[];
  private messageIndex=0;
  private messageSeconds=0;
  private repeatFrom=0;
  private hint='';
  private readonly frost=document.createElement('div');
  private frostOpacity=0;
  private effects?:ReturnType<typeof effectBar>;
  private effectEvents=new AbortController();
  private effectKey='';
  private readonly dropHint=document.createElement('div');
  readonly fps=document.createElement('button');
  private fpsElapsedMs=0;
  private t=hudTexts.ru;

  constructor(private readonly level:Pick<import('../levels/LevelDefinition').LevelDefinition,'id'|'campaign'|'sandbox'>,
    private readonly cleanup:import('../systems/cleanup/WaveCleanup').WaveCleanup){
    this.root.classList.add('run-hud');
    this.fps.className='ut-fps';
    this.fps.type='button';
    this.fps.disabled=true;
    this.fps.textContent='— FPS';
    this.root.querySelector('.ut-actions')!.prepend(this.fps);
    this.frost.className='frost-edges';
    this.frost.setAttribute('aria-hidden','true');
    document.querySelector('#game-canvas')!.after(this.frost);
    const playerPanel=this.root.querySelector('.ut-player')!;
    playerPanel.prepend(this.player.element);
    playerPanel.append(this.passenger.element);
    this.root.querySelector('.ut-wave')!.prepend(this.core.element);
    this.dropHint.className='held-kit-action';
    this.dropHint.hidden=true;
    this.root.append(this.assistant.element,this.dropHint);
    const unsubscribe=languageSettings.subscribe(code=>{
      this.t=translateHud(this.root,code);
      this.dropHint.textContent='R · '+this.t.drop;
      this.effects?.translate(this.t);
    });
    this.events.signal.addEventListener('abort',unsubscribe);
  }

  showFps(value:number,elapsedMs:number){
    this.fpsElapsedMs+=elapsedMs;
    if(this.fpsElapsedMs<500 || !Number.isFinite(value))return;
    this.fpsElapsedMs=0;
    setText(this.fps,Math.round(value)+' FPS');
  }

  update(player:PlayerCharacter,core:Core,profile:PlayerProfile,wallet:RunProfile,
    waves:EnemyWaveController,scenario:LevelScenario,ammoNotice='',dt=0,target?:Vector3){
    this.player.set(Math.ceil(player.health),player.maxHealth);
    this.core.set(Math.ceil(core.health),core.maxHealth);
    setText(this.coins,wallet.unlimited?'∞':String(wallet.coins));
    setText(this.xp,String(profile.experience));
    const s=waves.status,t=this.t,range=waves.totalWaves===0;
    const run=this.level.campaign;
    this.passenger.update(run?.quests.current);
    this.training=scenario instanceof TutorialScenario && scenario.step ? scenario : undefined;
    const safe=run?.safe && !this.training?.combat;
    const ru=t===hudTexts.ru;
    const counting=!range && (s.phase==='preparation'||s.phase==='intermission');
    const seconds=Math.ceil(s.secondsRemaining);
    const part=(n:number)=>String(n).padStart(2,'0');
    if(this.enemies.hidden!==(range||!!safe)){
      this.wave.parentElement!.hidden=range||!!safe;
      this.enemies.hidden=range||!!safe;
    }
    const test=this.level.sandbox;
    setText(this.wave,test?test.number+' / '+test.presets.length:waves.endlessLimit?'∞':s.wave+(waves.totalWaves?' / '+waves.totalWaves:''));
    setText(this.remaining,String(waves.enemiesRemaining));
    setText(this.phase,this.training && !this.training.combat ? (ru?'Обучение':'Tutorial') : safe?(ru?'На орбите · ':'Orbit · ')+run.travel.current.name:range?t.training:counting?t.attackIn:s.phase==='complete'?t.win:s.phase==='objectives'?t.prep:t.battle);
    setText(this.timer,counting && !safe?part(Math.floor(seconds/60))+':'+part(seconds%60):'');
    if(this.training){
      this.guide??=new TutorialHud(this.root,this.assistant);
      this.guide.update(this.training,this.cleanup,ru,player.camera,target);
      return;
    }
    if(this.guide){
      this.guide.dispose();
      this.guide=undefined;
    }

    const translate=(label:string)=>t===hudTexts.en?english[label] ?? label:label;
    const messages=scenario.requirements.items.filter(task=>!task.complete).map(task=>translate(task.label));
    const tips=!messages.length && (safe || counting);
    this.repeatFrom=0;
    if(tips){
      if(run && !safe && s.phase==='preparation'){
        const name=run.travel.current.name;
        messages.push(ru?'Ух, быстро долетели! На орбите '+name+'. Готовь оборону!':'That was fast! Orbiting '+name+'. Get ready!');
        this.repeatFrom=1;
      }
      if(ammoNotice)messages.push(ammoNotice);
      if(safe)messages.push(ru?'Выбери планету на компьютере за ядром.':'Pick a planet at the computer behind the core.');
      messages.push(t.buyTurretsTip,t.reloadTurretsTip,t.protectCoreTip,t.repairWallsTip,t.unlockRoomsTip);
    }else{
      if(!messages.length)messages.push(range?t.rangeHint:translate(scenario.objective));
      if(ammoNotice && !range && !scenario.requirements.items.length)messages.unshift(ammoNotice);
    }
    if(run && s.phase==='objectives' && !this.cleanup.ready){
      const cleanup=this.cleanup;
      const hint=cleanup.canConfirm && !scenario.canConfirmLaunch ?
        (ru?'Убрано. Заверши ремонт и перезарядку до сброса.':'Clean. Finish repairs and reloading before ejecting.') : cleanup.canConfirm ?
        (ru?'Закрой шлюз и нажми «Сброс» для старта.':'Close the airlock and press Eject to start.') :
        (ru?'Собери мусор пылесосом · ':'Vacuum debris · ')+cleanup.percent+' / '+cleanup.threshold+'%';
      const index=messages.indexOf(translate(levelTexts.clean));
      if(index>=0)messages[index]=hint;
      else messages.unshift(hint);
    }
    if(run?.sessionOnly)messages.push(ru?'Сохранение доступно только до закрытия вкладки.':'This run is saved only until the tab closes.');
    if(test){
      messages.length=0;
      const pack=waves.landingNumber;
      const group=pack?(ru?' · Пачка ':' · Pack ')+pack+'/'+test.packs.length:'';
      messages.push(threatLabel(test.attack,ru)+group+' · '+test.total+(ru?' врагов · Боссы ':' enemies · Bosses ')+test.bosses+
        (ru?' · Tab открывает стенд':' · Tab opens sandbox'));
    }
    if(messages.length!==this.messages.length || messages.some((value,i)=>value!==this.messages[i])){
      this.messages=messages;
      this.messageIndex=-1;
      this.nextMessage();
    }else if(messages.length>1 && !this.hint){
      this.messageSeconds+=dt;
      if(this.messageSeconds>=(tips?assistantConfig.tipIntervalSeconds:assistantConfig.messageIntervalSeconds))this.nextMessage();
    }
  }

  private nextMessage(){
    if(++this.messageIndex>=this.messages.length)this.messageIndex=this.repeatFrom;
    this.messageSeconds=0;
    this.assistant.say(this.hint || this.messages[this.messageIndex]);
  }

  showBuff(buffs:BuffSystem,price?:number,slowed=false,blocked?:ShopBlock,roomHint=''){
    const hint=blocked?this.t[blocked]:price===undefined?roomHint:this.t.fix+' · '+this.t.hammer+' · '+price+' '+(this.t===hudTexts.ru?'мон.':'coins');
    if(!this.training && hint!==this.hint){
      this.hint=hint;
      this.assistant.say(hint || this.messages[this.messageIndex]);
    }
    let signature=this.frostOpacity>0?(slowed?'freezing':'cold'):'';
    for(const key of drinkKeys){
      const buff=buffs.get(key);
      if(buff)signature+='|'+key+buff.waves+':'+buff.bonusPercent;
    }
    if(this.effectKey===signature)return;
    this.effectKey=signature;
    const effects:Effect[]=[];
    for(const key of drinkKeys){
      const buff=buffs.get(key);
      if(buff)effects.push({id:drinks[key],waves:buff.waves,bonus:buff.bonusPercent});
    }
    if(this.frostOpacity>0)effects.push({id:'frost',mild:!slowed});
    this.effectEvents.abort();
    this.effects?.element.remove();
    this.effects=undefined;
    if(!effects.length)return;
    this.effectEvents=new AbortController();
    this.effects=effectBar(effects,this.effectEvents.signal);
    this.effects.element.setAttribute('aria-label',this.t.effects);
    this.effects.translate(this.t);
    this.root.append(this.effects.element);
  }

  showDropHint(show:boolean){if(this.dropHint.hidden===show)this.dropHint.hidden=!show;}
  showFrost(opacity:number){
    if(this.frostOpacity===opacity)return;
    this.frostOpacity=opacity;
    this.frost.style.opacity=String(opacity);
    this.frost.classList.toggle('is-cold',opacity>0);
  }
  dispose(){
    this.events.abort();
    this.effectEvents.abort();
    this.root.remove();
    this.frost.remove();
  }
}
