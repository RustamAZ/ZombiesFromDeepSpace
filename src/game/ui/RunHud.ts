import type { Core } from '../entities/core/Core';
import type { PlayerCharacter } from '../entities/player/PlayerCharacter';
import type { PlayerProfile } from '../data/profile/PlayerProfile';
import type { RunProfile } from '../data/profile/RunProfile';
import type { EnemyWaveController } from '../systems/waves/EnemyWaveController';
import { texts } from './texts';
import { levelTexts } from './levelTexts';
import type { LevelScenario } from '../levels/scenarios/LevelScenario';
import type { BuffSystem } from '../systems/buffs/BuffSystem';

type HealthMeter={track:HTMLDivElement;fill:HTMLDivElement;value:HTMLSpanElement};

export class RunHud {
  private readonly root: HTMLDivElement;
  private readonly left: HTMLDivElement;
  private readonly player: HealthMeter;
  private readonly core: HealthMeter;
  private readonly wallet: HTMLDivElement;
  private readonly gold: HTMLSpanElement;
  private readonly experience: HTMLSpanElement;
  private readonly center: HTMLDivElement;
  private readonly centerHeading: HTMLDivElement;
  private readonly centerMain: HTMLDivElement;
  private readonly objective=document.createElement('p');
  private readonly tasks=document.createElement('ul');
  private readonly buff=document.createElement('div');
  private readonly frost=document.createElement('div');
  private frostOpacity=0;
  private readonly dropHint=document.createElement('div');
  constructor() {
    this.frost.className='frost-edges';
    this.frost.setAttribute('aria-hidden','true');
    document.querySelector('#game-canvas')!.after(this.frost);
    this.root=document.createElement('div'); this.root.className='run-hud';
    this.left=document.createElement('div'); this.left.className='run-hud__left';
    this.center=document.createElement('div'); this.center.className='run-hud__center';
    this.root.append(this.left,this.center);
    this.player=this.createMeter(texts.player,'player',this.left);
    const objective=this.objective;
    objective.className='run-hud__objective';
    objective.textContent=texts.objective;
    this.wallet=document.createElement('div'); this.wallet.className='run-wallet';
    const coin=document.createElement('span'); coin.className='run-wallet__coin';
    coin.setAttribute('aria-hidden','true');
    this.gold=document.createElement('span'); this.gold.className='run-wallet__amount';
    this.experience=document.createElement('span'); this.experience.className='run-wallet__experience';
    this.wallet.append(coin,this.gold,this.experience);
    this.buff.hidden=true;
    this.buff.style.whiteSpace='pre-line';
    this.left.append(this.wallet,this.buff,objective);
    this.tasks.className='run-hud__tasks';
    this.left.append(this.tasks);
    this.core=this.createMeter(texts.core,'core',this.center);
    this.centerHeading=document.createElement('div'); this.centerHeading.className='wave-center-status__heading';
    this.centerMain=document.createElement('div'); this.centerMain.className='wave-center-status__main';
    this.center.append(this.centerHeading,this.centerMain);
    this.dropHint.className='held-kit-action';
    this.dropHint.textContent=`R · ${texts.interactR.drop}`;
    this.dropHint.hidden=true;
    document.querySelector('#workshop')!.append(this.root,this.dropHint);
  }
  update(player: PlayerCharacter, core: Core, profile: PlayerProfile,
    run: RunProfile, waves: EnemyWaveController, scenario:LevelScenario): void {
    this.objective.textContent=scenario.objective;
    const signature=scenario.requirements.items.map(item=>`${item.complete}:${item.label}`).join('|');
    if (this.tasks.dataset.signature!==signature) {
      this.tasks.dataset.signature=signature;
      this.tasks.replaceChildren(...scenario.requirements.items.map(item=>{
        const row=document.createElement('li');
        row.textContent=`${item.complete?levelTexts.done:levelTexts.pending}: ${item.label}`;
        row.classList.toggle('is-complete',item.complete); return row;
      }));
    }
    this.updateMeter(this.player,player.health,player.maxHealth);
    this.updateMeter(this.core,core.health,core.maxHealth);
    this.gold.textContent=`${texts.coins}: ${run.coins}`;
    this.experience.textContent=`${texts.experience}: ${profile.experience}`;
    const s=waves.status;
    if(waves.totalWaves===0) {
      this.center.classList.remove('wave-center-status--cleanup');
      this.centerHeading.textContent=texts.mannequinRange;
      this.centerMain.textContent=texts.mannequinRangeHint;
      return;
    }
    const counting=s.phase==='preparation' || s.phase==='intermission';
    const cleaning=s.phase==='objectives';
    const complete=s.phase==='complete';
    this.center.classList.toggle('wave-center-status--cleanup',cleaning || complete);
    this.centerHeading.textContent=waves.endlessLimit ? 'Бесконечная волна' : texts.waveProgress(s.wave,waves.totalWaves);
    this.centerMain.textContent=complete ? levelTexts.victory : cleaning ? levelTexts.tasks : counting
      ? `${Math.ceil(s.secondsRemaining)} с` : waves.endlessLimit
      ? `Зомби ${s.remaining} / ${waves.endlessLimit}` : texts.enemiesRemaining(s.remaining);
  }
  showBuff(buffs:BuffSystem,repair?:string) {
    const ammo=buffs.get('ammo'),speed=buffs.get('speed');
    let label=ammo ? 'Боезапас +'+ammo.bonusPercent+'% · волн '+ammo.waves : '';
    const health=buffs.get('health');
    if (health) label+=(label ? '\n' : '')+'Макс. HP +'+health.bonusPercent+'% · волн '+health.waves;
    if (speed) label+=(label ? '\n' : '')+'Скорость +'+speed.bonusPercent+'% · волн '+speed.waves;
    const damage=buffs.get('heroDamage');
    if (damage) label+=(label ? '\n' : '')+'Урон героя +'+damage.bonusPercent+'% · волн '+damage.waves;
    if (repair) label=repair;
    if (this.buff.textContent!==label) {
      this.buff.textContent=label;
      this.buff.hidden=!label;
    }
  }
  showDropHint(show:boolean):void { this.dropHint.hidden=!show; }
  showFrost(opacity:number):void {
    if (this.frostOpacity===opacity) return;
    this.frostOpacity=opacity;
    this.frost.style.opacity=String(opacity);
    this.frost.classList.toggle('is-cold',opacity>0);
  }
  dispose(): void { this.root.remove(); this.dropHint.remove(); this.frost.remove(); }
  private createMeter(label:string,kind:string,parent:HTMLElement):HealthMeter {
    const root=document.createElement('div'); root.className=`health-meter health-meter--${kind}`;
    const heading=document.createElement('div'); heading.className='health-meter__heading';
    const name=document.createElement('span'); name.textContent=label;
    const value=document.createElement('span'); value.className='health-meter__value';
    heading.append(name,value);
    const track=document.createElement('div'); track.className='health-meter__track';
    track.setAttribute('role','progressbar'); track.setAttribute('aria-label',label);
    track.setAttribute('aria-valuemin','0');
    const fill=document.createElement('div'); fill.className='health-meter__fill';
    track.append(fill); root.append(heading,track); parent.append(root);
    return {track,fill,value};
  }
  private updateMeter(meter:HealthMeter,health:number,maxHealth:number):void {
    const value=Math.max(0,Math.min(maxHealth,Math.ceil(health)));
    meter.value.textContent=`${value} / ${maxHealth}`;
    meter.fill.style.width=`${maxHealth>0 ? 100*value/maxHealth : 0}%`;
    meter.track.setAttribute('aria-valuenow',String(value));
    meter.track.setAttribute('aria-valuemax',String(maxHealth));
  }
}
