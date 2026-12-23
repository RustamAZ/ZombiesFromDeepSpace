import type { CampaignActions } from './CampaignActions';
import type { RoomKind } from '../../systems/contracts/config';
import { roomNames } from './CampaignDialogs';
import { icon } from '../components/gameIcons';

const art={
  core:icon('core'),cryoStorage:icon('frost'),canteen:icon('burger'),greenhouse:icon('pumpkin'),
  ammoStorage:icon('cartridge'),
  arcade:`<svg viewBox="0 0 64 64" aria-hidden="true" stroke="#111a3d" stroke-width="4" stroke-linejoin="round">
    <path d="M7 25Q10 10 23 14L32 16 41 14Q54 10 57 25L62 47Q60 57 51 52L40 42H24L13 52Q4 57 2 47Z" fill="#ce66fa"/>
    <path d="M11 28H27M19 20V36" stroke="#fff1cd" stroke-width="5"/><circle cx="42" cy="31" r="4" fill="#ffbb27" stroke="none"/>
    <circle cx="50" cy="24" r="4" fill="#66fffa" stroke="none"/></svg>`
};

export class ShipPanel {
  readonly element=document.createElement('section');
  private order:RoomKind[];
  private selected?:RoomKind;
  private readonly names;
  private readonly slots;
  private readonly list;
  private readonly apply;
  private readonly reset;
  private readonly enabled;

  constructor(private readonly actions:CampaignActions,private readonly ru:boolean){
    const run=actions.campaign;
    this.order=[...run.modules];
    this.names={core:ru?'Реакторная':'Reactor',...roomNames[ru?'ru':'en']};
    const layout=actions.shipLayout;
    this.slots=new Map(['core',...this.order].map((id,i)=>[id,layout[i]]));
    this.enabled=run.canReorder && !actions.tutorialDestination;
    const hint=run.active ? (ru?'Перестановка доступна после контракта.':'Finish the contract before rearranging rooms.') :
      run.recovery ? (ru?'Сначала зачисти новый модуль.':'Secure the new module first.') :
      !this.enabled ? (ru?'Подключи хотя бы два дополнительных модуля для перестановки.':'Connect at least two additional modules to rearrange them.') :
      (ru?'Перетащи модуль на другой или нажми на два модуля, чтобы поменять их местами.':
        'Drag a module onto another or select two modules to swap them.');
    this.element.className='nav-ship';
    this.element.hidden=true;
    this.element.innerHTML=`<div class="ship-heading"><h3>${ru?'Схема корабля':'Ship layout'}</h3>
      <span>${icon('turret')}${ru?'Исправные турели / места':'Active turrets / slots'}</span></div>
      <div class="ship-direction"><b>${ru?'Ядро':'Core'}</b><i></i><strong>◀ ${ru?'Высадка врагов':'Enemy entry'}</strong></div>
      <div class="ship-chain"></div>
      <div class="ship-tools"><span>${hint}</span>
      <button class="ship-reset">${ru?'Сбросить':'Reset'}</button>
      <button class="ship-apply">${ru?'Применить':'Apply'}</button></div>`;
    this.list=this.element.querySelector<HTMLElement>('.ship-chain')!;
    this.reset=this.element.querySelector<HTMLButtonElement>('.ship-reset')!;
    this.apply=this.element.querySelector<HTMLButtonElement>('.ship-apply')!;
    this.reset.onclick=()=>{this.order=[...run.modules];this.selected=undefined;this.draw();};
    this.apply.onclick=()=>actions.reorder(this.order);
    this.draw();
  }

  private draw(){
    const original=this.actions.campaign.modules;
    this.apply.disabled=this.reset.disabled=!this.enabled || this.order.every((id,i)=>original[i]===id);
    this.list.replaceChildren();
    const chain=['core' as const,...this.order];
    for(const [index,id] of chain.entries()){
      const card=document.createElement('button');
      card.className='ship-module';
      card.dataset.module=id;
      card.disabled=id==='core' || !this.enabled;
      card.setAttribute('aria-pressed',String(this.selected===id));
      const {installed,capacity}=this.slots.get(id)!;
      card.innerHTML=`<small>${id==='core'?icon('lock'):'0'+index}</small>
        <div>${art[id]}</div><strong>${this.names[id]}</strong>
        <span>${icon('turret')}${installed} / ${capacity}</span>
        <i>${id==='core'?(this.ru?'Закреплено':'Fixed'):'⠿'}</i>`;
      if(id!=='core' && this.enabled)this.bind(card,id);
      this.list.append(card);
    }
  }

  private swap(a:RoomKind,b:RoomKind){
    const i=this.order.indexOf(a),j=this.order.indexOf(b);
    [this.order[i],this.order[j]]=[b,a];
    this.selected=undefined;
    this.draw();
    this.list.querySelector<HTMLButtonElement>(`[data-module="${a}"]`)?.focus({preventScroll:true});
  }

  private bind(card:HTMLButtonElement,id:RoomKind){
    card.onclick=()=>{
      if(this.selected && this.selected!==id)return this.swap(this.selected,id);
      this.selected=this.selected===id?undefined:id;
      card.setAttribute('aria-pressed',String(!!this.selected));
    };
    card.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0 || !this.element.contains(card))return;
      if(e.isTrusted)card.setPointerCapture(e.pointerId);
      let dragging=false,over:HTMLButtonElement|undefined;
      const move=(event:PointerEvent)=>{
        if(event.pointerId!==e.pointerId)return;
        const x=event.clientX-e.clientX, y=event.clientY-e.clientY;
        if(!dragging && Math.hypot(x,y)<5)return;
        dragging=true;
        card.classList.add('dragging');
        card.style.transform='translate('+x+'px,'+y+'px)';
        over?.classList.remove('drop');
        const target=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLButtonElement>('.ship-module:enabled');
        over=target && target!==card && this.list.contains(target)?target:undefined;
        over?.classList.add('drop');
      };
      const end=(event:PointerEvent)=>{
        if(event.pointerId!==e.pointerId)return;
        card.onpointermove=card.onpointerup=card.onpointercancel=card.onlostpointercapture=null;
        if(event.type==='pointerup')move(event);
        if(!dragging)return;
        card.style.transform='';
        card.classList.remove('dragging');
        over?.classList.remove('drop');
        if(event.type==='pointerup' && over)this.swap(id,over.dataset.module as RoomKind);
        else this.draw();
      };
      card.onpointermove=move;
      card.onpointerup=card.onpointercancel=card.onlostpointercapture=end;
    };
  }
}
