import { meterConfig } from '../config';
import { icon, type GameIcon } from './gameIcons';
import type { HudLabel } from '../../data/localization/hudTexts';
import './gameControls.css';

export function healthBar(kind:'heart'|'core'|'passenger',name:HudLabel,current:number,max:number) {
  const meter=document.createElement('div');
  meter.className='gc-meter gc-'+kind;
  meter.innerHTML=`<span>${kind==='passenger'?'':icon(kind)}</span><div role="meter" data-label="${name}" aria-valuemin="0" aria-valuemax="${max}">
    <i></i><strong></strong></div>`;
  const track=meter.querySelector('div')!;
  const label=meter.querySelector('strong')!;
  let last=-1;
  function set(value:number,limit=max){
    if(value===last && limit===max)return;
    last=value;
    max=limit;
    track.setAttribute('aria-valuemax',String(max));
    const hp=Math.min(max,Math.max(0,value));
    track.setAttribute('aria-valuenow',String(hp));
    track.style.setProperty('--remaining',(max>0?hp/max*100:0)+'%');
    label.textContent=hp+' / '+max;
    meter.classList.toggle('critical',hp/max<=meterConfig.criticalHealthFraction);
  }
  set(current);
  return {element:meter,set};
}

export function iconButton(id:GameIcon,label:HudLabel){
  return `<button type="button" class="gc-icon-button" data-icon="${id}" data-title="${label}" data-label="${label}">${icon(id)}</button>`;
}

export function modal(title:HudLabel,id:string,content:string){
  const dialog=document.createElement('dialog');
  dialog.className='gc-dialog';
  dialog.setAttribute('aria-labelledby',id);
  dialog.innerHTML=`<header><h2 id="${id}" data-text="${title}"></h2>${iconButton('close','close')}</header>
    <div class="gc-body">${content}</div>`;
  dialog.querySelector('button')!.onclick=()=>dialog.close();
  return dialog;
}

export function percentControl(label:HudLabel,value:number,min:number,max:number,step:number){
  const row=document.createElement('label');
  row.className='gc-range';
  row.innerHTML=`<span data-text="${label}"></span><output></output>
    <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-label="${label}">`;
  const slider=row.querySelector('input')!;
  const update=()=>{
    slider.style.setProperty('--amount',(slider.valueAsNumber-min)/(max-min)*100+'%');
    row.querySelector('output')!.value=slider.value+'%';
    slider.setAttribute('aria-valuetext',slider.value+'%');
  };
  slider.oninput=update;
  update();
  return row;
}
