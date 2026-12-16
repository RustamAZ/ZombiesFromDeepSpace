import { icon } from './gameIcons';
import type { HudText } from '../../data/localization/hudTexts';
import './playerNotices.css';

export function shipAssistant(next:()=>void){
  const element=document.createElement('button');
  element.type='button';
  element.className='gc-assistant';
  element.dataset.title='next';
  element.innerHTML=`${icon('assistant')}<strong data-text="assistant"></strong><span aria-live="polite"></span>`;
  element.onclick=next;
  const text=element.querySelector('span')!;
  return {element,say(message:string){text.textContent=message;}};
}

export type Effect={
  id:'ammoSoda'|'orangeSoda'|'frostCola'|'cola'|'frost';
  waves?:number;
  bonus?:number;
  mild?:boolean;
};

export function effectBar(effects:readonly Effect[],signal:AbortSignal){
  const bar=document.createElement('section');
  bar.className='gc-effects';
  bar.dataset.label='effects';
  const hint=document.createElement('div');
  hint.className='gc-effect-hint';
  hint.hidden=true;
  const hide=()=>{
    bar.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded','false');
    hint.hidden=true;
  };
  const buttons=effects.map(({id,waves})=>{
    const button=document.createElement('button');
    button.type='button';
    button.dataset.effect=id;
    button.setAttribute('aria-expanded','false');
    button.innerHTML=icon(id)+(waves===undefined?'':`<b>${waves}</b>`);
    const show=()=>{
      hide();
      hint.textContent=button.getAttribute('aria-label');
      hint.hidden=false;
      button.setAttribute('aria-expanded','true');
    };
    button.onpointerenter=e=>{if(e.pointerType==='mouse')show();};
    button.onpointerleave=e=>{if(e.pointerType==='mouse')hide();};
    button.onfocus=()=>{if(button.matches(':focus-visible'))show();};
    button.onblur=hide;
    button.onclick=()=>button.getAttribute('aria-expanded')==='true'?hide():show();
    bar.append(button);
    return button;
  });
  bar.append(hint);
  document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target as Node))hide();},{signal});
  bar.onkeydown=e=>{
    if(e.key==='Escape' && !hint.hidden){hide();e.stopPropagation();}
  };
  return {element:bar,translate(t:HudText){
    effects.forEach(({id,waves,bonus,mild},i)=>{
      const description=mild?t.cold:bonus===undefined?t[id]:t[id].replace(/\+\d+%/,'+'+bonus+'%');
      const label=waves===undefined?description:description+' · '+t.duration(waves);
      buttons[i].setAttribute('aria-label',label);
      if(buttons[i].getAttribute('aria-expanded')==='true')hint.textContent=label;
    });
  }};
}
