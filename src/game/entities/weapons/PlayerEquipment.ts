import type { HandItemActionContext } from './HandItem';
import { type EquipmentSlotId, WeaponSlot } from './WeaponSlot';
import { heldItemSwitchConfig } from './view/heldItemSwitch/config';

type SwitchPhase = 'idle' | 'lowering' | 'raising';

export class PlayerEquipment {
  private readonly ordered:WeaponSlot[];
  get slots():readonly WeaponSlot[]{return this.ordered;}
  private selected: WeaponSlot;
  private visibleSlot: WeaponSlot;
  private switchPhase: SwitchPhase = 'idle';
  private switchDepth = 0;
  private actionActive = false;
  private blockActionUntilRelease = false;

  constructor(slots: readonly WeaponSlot[], initialSlotId: EquipmentSlotId) {
    if (slots.length === 0) throw new Error('Player equipment requires at least one slot');
    const ids = new Set<EquipmentSlotId>();
    const orders = new Set<number>();
    for (const slot of slots) {
      if (ids.has(slot.id)) throw new Error(`Duplicate equipment slot id: ${slot.id}`);
      if (orders.has(slot.order)) throw new Error(`Duplicate equipment slot order: ${slot.order}`);
      ids.add(slot.id); orders.add(slot.order);
    }
    this.ordered = [...slots].sort((a, b) => a.order - b.order);
    const selected = this.slots.find(slot => slot.id === initialSlotId);
    if (!selected) throw new Error(`Initial equipment slot is missing: ${initialSlotId}`);
    this.selected = selected;
    this.visibleSlot = selected;
  }

  add(slot:WeaponSlot){
    if(this.ordered.some(s=>s.id===slot.id || s.order===slot.order))throw new Error('Duplicate slot '+slot.id);
    this.ordered.push(slot);
    this.ordered.sort((a,b)=>a.order-b.order);
  }

  get switching(){return this.switchPhase!=='idle';}
  get selectedId(): EquipmentSlotId { return this.selected.id; }
  get selectedSlot(): WeaponSlot { return this.selected; }

  select(id: EquipmentSlotId, primaryActionPressed: boolean): boolean {
    const next = this.slots.find(slot => slot.id === id);
    if (!next || !next.item.selectable || next === this.selected) return false;
    this.finishAction();
    this.selected = next;
    this.blockActionUntilRelease ||= primaryActionPressed;
    this.switchPhase = next === this.visibleSlot ? 'raising' : 'lowering';
    return true;
  }

  updatePrimaryAction(pressed: boolean, enabled: boolean, context: HandItemActionContext,
    primaryPresses=0, allowAutoFire=false, primaryReleased=false): boolean {
    const wasBlocked=this.blockActionUntilRelease;
    if (!pressed) this.blockActionUntilRelease = false;
    if (!enabled || this.blockActionUntilRelease || this.switchPhase !== 'idle') {
      this.finishAction();
      if (pressed) this.blockActionUntilRelease = true;
      return false;
    }
    if(this.selected.item.primaryTrigger === 'release') {
      return primaryReleased && !wasBlocked && this.selected.item.startPrimaryAction(context);
    }
    if(this.selected.item.primaryTrigger === 'press') {
      this.finishAction();
      let used=false;
      for(let i=0;i<primaryPresses;++i)
        used=this.selected.item.startPrimaryAction(context) || used;
      return used;
    }
    if (!pressed) {
      this.finishAction();
      return allowAutoFire && (this.selected.item.tryAutoFire?.(context) ?? false);
    }
    if (!this.actionActive) {
      this.actionActive = true;
      return this.selected.item.startPrimaryAction(context);
    }
    return this.selected.item.continuePrimaryAction(context);
  }

  updateViews(deltaSeconds: number, aspectRatio: number, itemsVisible: boolean): void {
    this.advanceSwitch(deltaSeconds);
    for (const slot of this.slots) {
      slot.item.view.setSwitchDepth(slot === this.visibleSlot ? this.switchDepth : 1);
      slot.item.view.setVisible(itemsVisible && slot === this.visibleSlot);
      slot.item.view.update(deltaSeconds, aspectRatio);
    }
  }

  private advanceSwitch(deltaSeconds: number): void {
    if (this.switchPhase === 'idle') return;
    if (this.switchPhase === 'lowering') {
      this.switchDepth = Math.min(1, this.switchDepth + Math.max(0, deltaSeconds) / heldItemSwitchConfig.lowerSeconds);
      if (this.switchDepth === 1) {
        this.visibleSlot = this.selected;
        this.switchPhase = 'raising';
      }
    } else {
      this.switchDepth = Math.max(0, this.switchDepth - Math.max(0, deltaSeconds) / heldItemSwitchConfig.raiseSeconds);
      if (this.switchDepth === 0) this.switchPhase = 'idle';
    }
  }

  cancelPrimaryAction(): void {
    this.finishAction();
    this.blockActionUntilRelease = true;
  }

  dispose(): void {
    this.finishAction();
    for (const slot of this.slots) slot.item.dispose();
  }

  private finishAction(): void {
    if (!this.actionActive) return;
    this.selected.item.endPrimaryAction();
    this.actionActive = false;
  }
}
