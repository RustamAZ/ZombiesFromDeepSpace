import type { Campaign } from '../../systems/run/Campaign';
import { contractConfig } from '../../systems/contracts/config';
import { roomNames } from './CampaignDialogs';
import { languageSettings } from '../../data/settings/LanguageSettings';
import { galaxyConfig, type PlanetType } from '../../systems/galaxy/config';
import { planetArt } from '../../shared/rendering/planetArt';
import type { Destination, GalaxyTravel, Planet } from '../../systems/galaxy/GalaxyTravel';
import { icon } from '../components/gameIcons';
import { labels } from './labels';
import { leagueLabel } from './leagueLabels';
import './galaxy.css';

function skulls(danger:number){
  const {league,skulls}=contractConfig.ranks[danger-1];
  return `<i class="nav-rank ${league}">${icon('skull').repeat(skulls)}</i>`;
}

function recovery(bonus:'player'|'core',ru:boolean){
  const target=bonus==='player'?(ru?'Игрок':'Player'):(ru?'Ядро':'Core');
  return target+' +'+Math.round(galaxyConfig.recoveryFraction*100)+'% HP';
}

const gate=`<svg viewBox="0 0 64 64" aria-hidden="true">
  <circle cx="32" cy="32" r="28" fill="#192943" stroke="#fdad39" stroke-width="4" stroke-dasharray="36 8"/>
  <path d="M17 20l12 12-12 12M33 20l12 12-12 12" fill="none" stroke="#ffdc72" stroke-width="6"/>
</svg>`;
const chest=`<svg viewBox="0 0 32 32" aria-hidden="true">
  <path d="M2 26V9L6 5H26L30 9V26Z" fill="#ed8420" stroke="#ffd649" stroke-width="3"/>
  <path d="M3 16H29" stroke="#703835" stroke-width="4"/><path d="M12 12H20V21H12Z" fill="#fff4af"/>
</svg>`;
const signal='<b class="nav-signal">?</b>';
export interface CampaignActions {
  readonly tutorialDestination?:Destination;
  campaign:Campaign;
  fly(to:Destination):void;
  evacuate():void;
  restart():void;
}

export class GalaxyMap {
  private readonly dialog=document.createElement('dialog');
  private readonly unsubscribe;
  private t=labels.ru;
  private selected:Destination;
  private flight?:Animation;
  private iris?:HTMLDialogElement;
  private readonly sprites=new Map<PlanetType,HTMLCanvasElement>();
  private readonly entries=new Map<Destination,{button:HTMLButtonElement;card:HTMLElement}>();
  private idle?:number;
  private confirming=false;

  constructor(private readonly travel:GalaxyTravel,private readonly resume:()=>void,private readonly actions?:CampaignActions) {
    this.selected=travel.current;
    this.dialog.className='galaxy-map';
    this.dialog.setAttribute('aria-labelledby','nav-title');
    this.dialog.oncancel=e=>{e.preventDefault();this.close();};
    this.dialog.onkeydown=e=>e.stopPropagation();
    document.body.append(this.dialog);
    this.unsubscribe=languageSettings.subscribe(lang=>{
      this.t=labels[lang];
      this.entries.clear();
      if(this.isOpen && !this.flight)this.render();
    });
    this.warmSprites();
  }

  private sprite(type:PlanetType){
    let art=this.sprites.get(type);
    if(!art){
      art=planetArt(type,320);
      this.sprites.set(type,art);
    }
    return art;
  }

  // Prepare one planet at a time in spare frames, never retaining any previous sector.
  private warmSprites(){
    if(!window.requestIdleCallback)return;
    const types=[...galaxyConfig.planetTypes];
    const next=()=>{
      const type=types.pop();
      if(type)this.sprite(type);
      this.idle=types.length?window.requestIdleCallback(next):undefined;
    };
    this.idle=window.requestIdleCallback(next);
  }

  get isOpen(){return this.dialog.open;}

  open() {
    if(!this.actions && this.entries.has(this.travel.current))this.select(this.travel.current);
    else {
      this.selected=this.travel.current;
      this.render();
    }
    this.dialog.showModal();
  }

  private close() {
    if(this.flight)return;
    this.dialog.close();
    this.resume();
  }

  dispose() {
    this.flight?.cancel();
    this.iris?.remove();
    if(this.idle!==undefined)window.cancelIdleCallback(this.idle);
    this.entries.clear();
    this.sprites.clear();
    this.unsubscribe();
    this.dialog.remove();
  }

  private render() {
    const {system,current}=this.travel,t=this.t;
    // Drop the link from cached canvases to cards and callbacks of the old sector.
    for(const art of this.sprites.values())art.remove();
    this.entries.clear();
    const routes=system.routes.map(([a,b])=>
      `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%"/>`);
    this.dialog.innerHTML=`<div class="nav-frame">
      <header>
        <span class="nav-compass">✦</span>
        <h2 id="nav-title">${t.system} <strong>${system.name}</strong></h2>
        <span class="nav-location">${t.orbit} <b>${current.name}</b></span>
        <button class="nav-close" aria-label="${t.close}">${icon('close')}</button>
      </header>
      <section class="nav-chart">
        <svg class="nav-lines" viewBox="0 0 960 630" preserveAspectRatio="none" aria-hidden="true">
          <path d="M-8 128L162 90 217 8 486 31 540 1 761 17 805 101 753 223 797 339 753 395 769 550 638 593 476 567 292 610 141 531 98 418 -8 405Z"/>
          ${routes.join('')}
        </svg>
      </section>
      <aside></aside>
      <footer><span><i></i>${t.you}</span><span><em></em>${t.route}</span><span>${gate}${t.gateway}</span></footer>
    </div>`;
    this.dialog.querySelector<HTMLButtonElement>('.nav-close')!.onclick=()=>this.close();
    const guided=this.actions?.tutorialDestination;
    if(this.actions && !guided){
      const {campaign,evacuate,restart}=this.actions;
      const ru=t===labels.ru;
      const action=document.createElement('button');
      action.className='nav-end';
      action.disabled=campaign.active && !campaign.canEscape;
      action.textContent=campaign.active
        ? campaign.canEscape ? (ru?'Эвакуация · 1/1':'Escape · 1/1') : (ru?'Эвакуация потрачена':'Escape used')
        : (ru?'Новый забег':'New run');
      const label=action.textContent;
      action.dataset.label=label;
      action.onclick=()=>{
        if(this.flight)return;
        if(!action.dataset.confirm){
          action.dataset.confirm='yes';
          action.textContent=campaign.active ? (ru?'Улететь без награды?':'Leave without reward?') : (ru?'Сбросить забег?':'Erase current run?');
          return;
        }
        this.dialog.close();
        if(campaign.active)evacuate();else restart();
      };
      this.dialog.querySelector('header')!.insertBefore(action,this.dialog.querySelector('.nav-close'));
    }
    const chart=this.dialog.querySelector('.nav-chart')!;
    for(const node of system.nodes) {
      const card=this.createCard(node);
      const btn=document.createElement('button');
      btn.className='nav-node '+node.kind;
      btn.disabled=!!guided && node!==guided;
      if(node===guided)btn.classList.add('guided');
      btn.style.left=node.x+'%'; btn.style.top=node.y+'%';
      btn.dataset.node=node.name;
      btn.setAttribute('aria-pressed','false');
      btn.innerHTML=`<span>${node.name}</span>`;
      if(node.kind==='planet'){
        const art=this.sprite(node.type);
        card.firstElementChild!.prepend(art);
        const thumbnail=document.createElement('canvas');
        thumbnail.width=thumbnail.height=192;
        thumbnail.getContext('2d')!.drawImage(art,0,0,192,192);
        btn.prepend(thumbnail);
        const run=this.actions?.campaign;
        const reward=run ? run.reward(node.name) : node.module;
        btn.insertAdjacentHTML('beforeend',run?.cleared.has(node.name) ? '<small class="nav-done">✓</small>' :
          `<small>${skulls(node.danger)}${chest}${reward?icon('core'):''}</small>`);
      }else{
        btn.insertAdjacentHTML('afterbegin',gate);
        if(node.bonus)btn.insertAdjacentHTML('beforeend',`<small>${recovery(node.bonus,t===labels.ru)}</small>`);
      }
      btn.onclick=()=>{
        if(!this.flight && node!==this.selected)this.select(node);
      };
      this.entries.set(node,{button:btn,card});
      chart.append(btn);
    }
    this.updateOrbit();
  }

  private updateOrbit(){
    const {current,system}=this.travel;
    this.dialog.querySelector('.nav-location b')!.textContent=current.name;
    for(const [node,{button}] of this.entries){
      if(node===current)button.setAttribute('aria-current','location');
      else button.removeAttribute('aria-current');
      button.dataset.reachable=String(this.travel.canJump(node));
    }
    this.dialog.querySelectorAll('.nav-lines line').forEach((line,i)=>{
      const [a,b]=system.routes[i];
      line.classList.toggle('direct',a===current || b===current);
    });
    this.select(this.selected);
  }

  private select(node:Destination){
    const action=this.dialog.querySelector<HTMLButtonElement>('.nav-end[data-confirm]');
    if(action){
      delete action.dataset.confirm;
      action.textContent=action.dataset.label!;
    }
    this.entries.get(this.selected)?.button.setAttribute('aria-pressed','false');
    this.selected=node;
    this.confirming=false;
    const {button,card}=this.entries.get(node)!;
    button.setAttribute('aria-pressed','true');
    const {current,system}=this.travel;
    this.dialog.querySelectorAll('.nav-lines line').forEach((line,i)=>{
      const [a,b]=system.routes[i];
      line.classList.toggle('chosen',(a===current && b===node)||(b===current && a===node));
    });
    const panel=this.dialog.querySelector('aside')!;
    if(panel!==card)panel.replaceWith(card);
    const jump=card.querySelector('button')!;
    const t=this.t;
    if(this.actions?.campaign.active){
      jump.disabled=true;
      jump.textContent=t===labels.ru?'Идёт контракт':'Contract active';
      return;
    }
    const guided=this.actions?.tutorialDestination;
    jump.disabled=!this.travel.canJump(node) || (!!guided && node!==guided);
    jump.classList.toggle('guided',node===guided);
    jump.textContent=node===current?t.select:jump.disabled?t.blocked:(node.kind==='exit'?t.exit:t.jump)+' \u00a0»';
  }

  private createCard(p:Destination){
    const t=this.t, card=document.createElement('aside');
    const run=this.actions?.campaign;
    const module=run?.reward(p.name);
    const ru=t===labels.ru;
    const body=p.kind==='planet' && run?.cleared.has(p.name)
      ? `<div class="nav-contract">✓ ${ru?'Безопасная орбита':'Safe orbit'}</div>`
      : p.kind==='planet'?`
      <div class="nav-row">${t.danger}<strong class="nav-league">${leagueLabel(contractConfig.ranks[p.danger-1].league,ru)} ${skulls(p.danger)}</strong></div>
      <div class="nav-row">${t.reward}<strong>${icon('coin')} ${p.reward}</strong></div>
      <div class="nav-contract"><small>${ru?'Волн':'Waves'} · ${contractConfig.ranks[p.danger-1].waves.length}</small>${t[p.contract]}</div>
      ${p.signal?`<div class="nav-extra">${signal}${t.signal}</div>`:''}
      ${module?`<div class="nav-extra">${icon('core')}${roomNames[languageSettings.language][module]}</div>`:''}`:
      `<div class="nav-warning">${t.warning}</div>${p.bonus?`<div class="nav-contract">${recovery(p.bonus,ru)}</div>`:''}`;
    card.innerHTML=`<div class="nav-profile">
      ${p.kind==='exit'?gate:''}<div><h3>${p.name}</h3>${p.kind==='planet'?t[p.type]:t.gateway}</div>
      </div>${body}
      <button class="nav-jump"></button>`;
    const jump=card.querySelector('button')!;
    jump.onclick=()=>{
      if(this.flight || jump.disabled || !this.travel.canJump(p))return;
      if(p.kind==='exit' && !this.confirming){
        this.confirming=true;
        jump.textContent=t.confirm+' \u00a0»';
        return;
      }
      this.fly(p);
    };
    return card;
  }

  private fly(to:Destination){
    const from=this.travel.current;
    const marker=document.createElement('i');
    marker.className='nav-flight';
    const chart=this.dialog.querySelector('.nav-chart')!;
    const {width,height}=chart.getBoundingClientRect();
    const position=(p:Destination)=>({transform:`translate(-50%,-50%) translate(${p.x*width/100}px,${p.y*height/100}px)`});
    chart.append(marker);
    this.dialog.querySelector('.nav-jump')!.textContent=this.t.travel;
    this.flight=marker.animate([position(from),position(to)],{duration:260,easing:'ease-in-out',fill:'forwards'});
    this.flight.onfinish=()=>{
      marker.remove();
      this.transitionTo(to);
    };
  }

  private transitionTo(to:Destination){
    // The map clips its corners. Use a separate top layer to cover the entire viewport.
    const iris=this.iris=document.createElement('dialog');
    iris.className='nav-iris';
    iris.setAttribute('aria-label',this.t.travel);
    iris.oncancel=e=>e.preventDefault();
    iris.onkeydown=e=>e.stopPropagation();
    document.body.append(iris);
    iris.showModal();
    const fade=matchMedia('(prefers-reduced-motion: reduce)').matches || !('registerProperty' in CSS);
    const frames=fade ? [{opacity:0},{opacity:1}] : [{'--nav-radius':'101%'},{'--nav-radius':'0%'}];
    if(fade)iris.style.background='#000';
    const timing={duration:fade?120:320,easing:'ease-in-out',fill:'both'} as const;
    this.flight=iris.animate(frames,timing);
    this.flight.onfinish=()=>{
      if(this.actions){
        this.actions.fly(to);
        // Release modal focus before restoring mouse lock and touch input.
        iris.close();
        this.dialog.close();
        iris.onkeydown=null;
        iris.show();
        this.resume();
      }else{
        this.travel.jump(to);
        this.selected=this.travel.current;
        if(this.entries.has(this.selected))this.updateOrbit();
        else this.render();
      }
      this.flight=iris.animate(frames,{...timing,direction:'reverse',delay:90});
      this.flight.onfinish=()=>{
        iris.remove();
        this.iris=undefined;
        this.flight=undefined;
      };
    };
  }
}
