import type { PlayerEquipment } from '../entities/weapons/PlayerEquipment';
import type { EquipmentSlotId } from '../entities/weapons/WeaponSlot';
import { icon } from './components/gameIcons';

const icons={primary:'blaster',maintenance:'hammer',cleanup:'vacuum',throwable:'pumpkin',consumable:'burger'} as const;

export function bindInventorySlot(button:HTMLButtonElement,select:()=>void){
  // A second finger on the HUD may never generate a click while a stick is held.
  let handledTouch=false;
  button.onpointerdown=event=>{
    handledTouch=event.pointerType==='touch' && event.button===0 && !button.disabled;
    if(!handledTouch)return;
    event.preventDefault();
    select();
  };
  button.onclick=event=>{
    // Keep mouse and keyboard activation without replaying a tap on release.
    if(!button.disabled && (!handledTouch || event.detail===0))select();
  };
}

export class EquipmentHud {
  private readonly root=document.createElement('div');
  private readonly slots=new Map<EquipmentSlotId,HTMLButtonElement>();

  constructor(parent:HTMLElement,equipment:PlayerEquipment,select:(id:EquipmentSlotId)=>void){
    this.root.className='ut-inventory';
    this.root.dataset.label='inventory';
    this.root.setAttribute('role','group');
    for(const {id,order,item} of equipment.slots){
      const button=document.createElement('button');
      button.type='button';
      button.dataset.slotId=id;
      button.dataset.title=button.dataset.label=icons[id];
      button.setAttribute('aria-keyshortcuts',String(order));
      button.innerHTML=icon(icons[id])+'<kbd>'+order+'</kbd>'+(item.count===undefined?'':'<b></b>');
      if(id==='consumable'){
        const info=document.createElement('span');
        info.className='item-info';
        info.hidden=true;
        button.append(info);
      }
      bindInventorySlot(button,()=>select(id));
      this.root.append(button);
      this.slots.set(id,button);
    }
    parent.append(this.root);
  }

  update(equipment:PlayerEquipment,vacuumAvailable:boolean,lockedSlot?:EquipmentSlotId){
    for(const {id,item} of equipment.slots){
      const button=this.slots.get(id)!;
      const selected=String(id===equipment.selectedId);
      if(button.getAttribute('aria-pressed')!==selected)button.setAttribute('aria-pressed',selected);
      const disabled=!!lockedSlot && id!==lockedSlot || !item.selectable || id==='cleanup' && !vacuumAvailable;
      if(button.disabled!==disabled)button.disabled=disabled;
      if(item.count!==undefined && button.dataset.status!==item.slotLabel){
        button.dataset.status=item.slotLabel;
        const info=button.querySelector<HTMLElement>('.item-info');
        if(info){
          info.hidden=!item.count;
          info.textContent=item.count?item.slotLabel.slice(item.config.displayName.length).trim():'';
        }
        button.querySelector('b')!.textContent=String(item.count);
      }
    }
  }

  dispose(){this.root.remove();}
}
