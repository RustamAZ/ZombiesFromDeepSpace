import type { PlayerEquipment } from '../entities/weapons/PlayerEquipment';
import type { EquipmentSlotId } from '../entities/weapons/WeaponSlot';

export class EquipmentHud {
  private readonly root=document.createElement('div');
  private readonly slots=new Map<EquipmentSlotId,HTMLDivElement>();

  constructor(equipment:PlayerEquipment) {
    this.root.className='equipment-hud';
    for (const slot of equipment.slots) {
      const element=document.createElement('div'); element.className='equipment-hud__slot';
      const number=document.createElement('strong'); number.textContent=String(slot.order);
      const label=document.createElement('span'); label.textContent=slot.item.config.displayName;
      element.append(number,label); this.root.append(element); this.slots.set(slot.id,element);
    }
    document.querySelector('#workshop')!.append(this.root);
    this.update(equipment);
  }

  update(equipment:PlayerEquipment,vacuumAvailable=true):void {
    for (const {id,item} of equipment.slots) {
      const element=this.slots.get(id)!;
      element.classList.toggle('is-selected',id===equipment.selectedId);
      element.classList.toggle('is-disabled',item.count===0 || id==='cleanup' && !vacuumAvailable);
      if (item.count!==undefined && element.dataset.count!==String(item.count)) {
        element.dataset.count=String(item.count);
        element.querySelector('span')!.textContent=item.config.displayName+' ×'+item.count;
      }
    }
  }
  dispose():void { this.root.remove(); }
}
