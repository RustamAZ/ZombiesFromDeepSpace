import type { EquipmentSlotId } from '../entities/weapons/WeaponSlot';

export interface RefitPose {
  feet:readonly [number,number,number];
  yaw:number;
  pitch:number;
  equipment:EquipmentSlotId;
  touch:boolean;
}
export type LevelResult=(completed:boolean,refit?:RefitPose)=>void;
