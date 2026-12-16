import { icon } from './gameIcons';
import type { HudText } from '../../data/localization/hudTexts';
import './turretPanel.css';

export type RoomStatus={
  name:'byRoom'|'reactor'|'canteen'|'storage'|'greenhouse'|'freezer'|'arcade';
  slots:readonly ('ready'|'low'|'empty'|'locked'|'lost'|'vacant')[];
};

export function turretPanel(rooms:readonly RoomStatus[],signal:AbortSignal){
  const panel=document.createElement('section');
  panel.className='gc-turrets';
  panel.dataset.label='byRoom';
  panel.innerHTML=`<div class="gc-turret-list" tabindex="0"></div>
    <div class="gc-turret-track" aria-hidden="true" hidden><div></div></div>`;
  const list=panel.querySelector('.gc-turret-list')!;
  const rows=rooms.map(({name,slots})=>{
    const row=document.createElement('section');
    row.dataset.label=name;
    let previous='';
    row.innerHTML=`<b data-title="readyCount"></b>
      <div class="gc-turret-slots">${slots.map(state=>
        `<span data-state="${state}" role="img">${icon('turret')}</span>`
      ).join('')}</div>`;
    list.append(row);
    const indicators=row.querySelectorAll<HTMLElement>('[data-state]');
    return (t:HudText,force:boolean)=>{
      const signature=slots.join();
      if(!force && previous===signature)return;
      previous=signature;
      const ready=slots.filter(state=>state==='ready').length;
      row.querySelector('b')!.textContent=ready+' / '+slots.length;
      row.querySelector('b')!.setAttribute('aria-label',t.count(ready,slots.length));
      indicators.forEach((element,i)=>{
        element.dataset.state=slots[i];
        element.title=`${t[name]} · ${t.slot} ${i+1} · ${t[slots[i]]}`;
        element.setAttribute('aria-label',element.title);
      });
    };
  });
  const track=panel.querySelector<HTMLElement>('.gc-turret-track')!;
  const thumb=track.querySelector('div')!;
  const updateScroll=()=>{
    const height=list.clientHeight;
    const range=list.scrollHeight-height;
    track.hidden=range<=0||height===0;
    if(track.hidden)return;
    const size=Math.min(height,Math.max(16,height*height/list.scrollHeight));
    const progress=Math.max(0,Math.min(1,list.scrollTop/range));
    thumb.style.height=`${size}px`;
    thumb.style.transform=`translateY(${progress*(height-size)}px)`;
  };
  const resize=new ResizeObserver(updateScroll);
  resize.observe(list);
  for(const row of list.children)resize.observe(row);
  list.addEventListener('scroll',updateScroll,{passive:true,signal});
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return {element:panel,translate(t:HudText){rows.forEach(update=>update(t,true));},
    refresh(t:HudText){rows.forEach(update=>update(t,false));}};
}
