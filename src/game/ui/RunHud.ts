import type { Core } from '../entities/core/Core';
import type { PlayerCharacter } from '../entities/player/PlayerCharacter';
import type { PlayerProfile } from '../data/profile/PlayerProfile';
import type { RunProfile } from '../data/profile/RunProfile';
import type { EnemyWaveController } from '../systems/waves/EnemyWaveController';
import type { LevelScenario } from '../levels/scenarios/LevelScenario';
import type { BuffSystem } from '../systems/buffs/BuffSystem';
import type { ShopBlock } from '../systems/interaction/InteractionActions';
import { levelTexts } from './levelTexts';
import { languageSettings } from '../data/settings/LanguageSettings';
import { hudTexts } from '../data/localization/hudTexts';
import { effectBar,shipAssistant,type Effect } from './components/PlayerNotices';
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
  private readonly core=healthBar('core','core',0,1);
  private readonly coins=this.root.querySelector('.ut-wallet b')!;
  private readonly xp=this.root.querySelector('.ut-wallet span:last-child b')!;
  private readonly wave=this.root.querySelector('.ut-wave-row strong span:last-child')!;
  private readonly enemies=this.root.querySelector<HTMLElement>('.ut-enemies')!;
  private readonly remaining=this.enemies.querySelector('span:last-child')!;
  private readonly timer=this.root.querySelector('.ut-wave b')!;
  private readonly phase=this.root.querySelector('.ut-wave>span span')!;
  private readonly assistant=shipAssistant(()=>this.nextMessage());
  private messages:string[]=[];
  private messageIndex=0;
  private nextAt=0;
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

  constructor(private readonly level:Pick<import('../levels/LevelDefinition').LevelDefinition,'id'|'campaign'>,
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
    this.root.querySelector('.ut-player')!.prepend(this.player.element);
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
    waves:EnemyWaveController,scenario:LevelScenario,ammoNotice=''){
    this.player.set(Math.ceil(player.health),player.maxHealth);
    this.core.set(Math.ceil(core.health),core.maxHealth);
    setText(this.coins,String(wallet.coins));
    setText(this.xp,String(profile.experience));
    const s=waves.status,t=this.t,range=waves.totalWaves===0;
    const run=this.level.campaign;
    const safe=run?.safe;
    const ru=t===hudTexts.ru;
    const counting=!range && (s.phase==='preparation'||s.phase==='intermission');
    const seconds=Math.ceil(s.secondsRemaining);
    const part=(n:number)=>String(n).padStart(2,'0');
    if(this.enemies.hidden!==(range||!!safe)){
      this.wave.parentElement!.hidden=range||!!safe;
      this.enemies.hidden=range||!!safe;
    }
    setText(this.wave,waves.endlessLimit?'∞':s.wave+(waves.totalWaves?' / '+waves.totalWaves:''));
    setText(this.remaining,String(waves.enemiesRemaining));
    setText(this.phase,safe?(ru?'На орбите · ':'Orbit · ')+run.travel.current.name:range?t.training:counting?t.attackIn:s.phase==='complete'?t.win:s.phase==='objectives'?t.prep:t.battle);
    setText(this.timer,counting?part(Math.floor(seconds/60))+':'+part(seconds%60):'');

    const translate=(label:string)=>t===hudTexts.en?english[label] ?? label:label;
    const messages=scenario.requirements.items.filter(task=>!task.complete).map(task=>translate(task.label));
    if(!messages.length)messages.push(range?t.rangeHint:translate(scenario.objective));
    if(ammoNotice && !range && !scenario.requirements.items.length)messages.unshift(ammoNotice);
    if(safe){
      messages.splice(0,messages.length,ru?'Выбери планету на компьютере за ядром.':'Pick a planet at the computer behind the core.');
    }else if(run && s.phase==='preparation'){
      const name=run.travel.current.name;
      messages.unshift(ru?'Ух, быстро долетели! На орбите '+name+'. Готовь оборону!':'That was fast! Orbiting '+name+'. Get ready!');
    }else if((run || this.level.id==='tutorial') && s.phase==='objectives' && !this.cleanup.ready){
      const cleanup=this.cleanup;
      const hint=cleanup.canConfirm && !scenario.canConfirmLaunch ?
        (ru?'Убрано. Заверши ремонт и перезарядку до сброса.':'Clean. Finish repairs and reloading before ejecting.') : cleanup.canConfirm ?
        (ru?'Закрой шлюз и нажми «Сброс» для старта.':'Close the airlock and press Eject to start.') :
        (ru?'Собери мусор пылесосом · ':'Vacuum debris · ')+cleanup.percent+' / '+cleanup.threshold+'%';
      const index=messages.indexOf(translate(levelTexts.clean));
      if(index>=0)messages[index]=hint;
      else messages.unshift(hint);
      if(this.level.id==='tutorial')messages.push(ru?'Мусорный шлюз справа от ядра. Выгрузи бак внутрь.':'Empty your vacuum into the airlock right of the core.');
    }
    if(run?.sessionOnly)messages.push(ru?'Сохранение доступно только до закрытия вкладки.':'This run is saved only until the tab closes.');
    if(messages.length!==this.messages.length || messages.some((value,i)=>value!==this.messages[i])){
      this.messages=messages;
      this.messageIndex=-1;
      this.nextMessage();
    }else if(messages.length>1 && performance.now()>this.nextAt)this.nextMessage();
  }

  private nextMessage(){
    this.messageIndex=(this.messageIndex+1)%this.messages.length;
    this.nextAt=performance.now()+6000;
    this.assistant.say(this.hint || this.messages[this.messageIndex]);
  }

  showBuff(buffs:BuffSystem,price?:number,slowed=false,blocked?:ShopBlock){
    const hint=blocked?this.t[blocked]:price===undefined?'':this.t.fix+' · '+this.t.hammer+' · '+price+' '+(this.t===hudTexts.ru?'мон.':'coins');
    if(hint!==this.hint){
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
