import { icon } from './gameIcons';
import type { HudText } from '../../data/localization/hudTexts';
import './turretPanel.css';

// An installed turret reports the fraction of its magazine remaining (0..1).
type Slot=number|'locked'|'lost'|'vacant';
export type RoomStatus={
  name:'byRoom'|'reactor'|'canteen'|'storage'|'greenhouse'|'freezer'|'arcade';
  slots:readonly Slot[];
};

function status(slot:Slot){
  return typeof slot!=='number' ? slot : slot<=0 ? 'empty' : slot<=.5 ? 'low' : 'ready';
}

export function turretPanel(rooms:readonly RoomStatus[],signal:AbortSignal){
  const panel=document.createElement('section');
  panel.className='gc-turrets';
  panel.dataset.label='byRoom';
  panel.innerHTML=`<button class="gc-turret-toggle" type="button" aria-expanded="false">
      <svg viewBox="0 0 26 34" aria-hidden="true">
        <path fill="#142d3e" stroke="#73ced3" stroke-width="1.5" d="M27 1H8L1 8v18l7 7h19Z"/>
        <path fill="none" stroke="currentColor" stroke-width="3.5" d="m17 10-7 7 7 7"/>
      </svg>
    </button>
    <div class="gc-turret-list" tabindex="0"></div>
    <div class="gc-turret-track" aria-hidden="true" hidden><div></div></div>`;
  const toggle=panel.querySelector<HTMLButtonElement>('.gc-turret-toggle')!;
  toggle.addEventListener('click',()=>{
    toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
  },{signal});
  const list=panel.querySelector('.gc-turret-list')!;
  const rows=rooms.map(({name,slots})=>{
    const row=document.createElement('section');
    row.dataset.label=name;
    const previous:Slot[]=[];
    row.innerHTML=`<b data-title="readyCount"></b>
      <div class="gc-turret-slots">${slots.map(slot=>
        `<span data-state="${status(slot)}" role="img">
          <svg class="gc-ammo-ring" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="14"/>
            <circle cx="16" cy="16" r="14" pathLength="100" stroke-dasharray="100" transform="rotate(-90 16 16)"/>
          </svg>${icon('turret')}</span>`
      ).join('')}</div>`;
    list.append(row);
    const indicators=row.querySelectorAll<HTMLElement>('[data-state]');
    const rings=row.querySelectorAll<SVGCircleElement>('.gc-ammo-ring circle:last-child');
    const count=row.querySelector('b')!;
    let lastReady=-1;
    return (t:HudText,force:boolean)=>{
      let ready=0;
      for(let i=0;i<slots.length;i++){
        const slot=slots[i], state=status(slot);
        if(state==='ready')ready++;
        if(!force && previous[i]===slot)continue;
        previous[i]=slot;
        const element=indicators[i];
        element.dataset.state=state;
        const fraction=typeof slot==='number' ? slot : 0;
        rings[i].style.strokeDashoffset=String(100*(1-fraction));
        const percent=typeof slot==='number' ? ` · ${Math.round(slot*100)}%` : '';
        element.title=`${t[name]} · ${t.slot} ${i+1} · ${t[state]}${percent}`;
        element.setAttribute('aria-label',element.title);
      }
      if(!force && lastReady===ready)return;
      lastReady=ready;
      count.textContent=ready+' / '+slots.length;
      count.setAttribute('aria-label',t.count(ready,slots.length));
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
  return {element:panel,translate(t:HudText){
    toggle.setAttribute('aria-label',t.byRoom);
    rows.forEach(update=>update(t,true));
  },
    refresh(t:HudText){rows.forEach(update=>update(t,false));}};
}
