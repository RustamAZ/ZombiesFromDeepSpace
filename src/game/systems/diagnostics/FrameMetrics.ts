export type FramePart = 'player' | 'heldItem' | 'projectiles' | 'zombieLogic' | 'zombieVisual' |
  'turretLogic' | 'turretVisual' | 'world' | 'ui' | 'render';
export type ZombiePart = 'visibility' | 'target' | 'controller' | 'pathBuild' | 'sight' | 'crowd' | 'combat' |
  'limbPose' | 'bodyPose' | 'death' | 'damage' | 'prepare' | 'spawn';
export type VacuumPart = 'search' | 'raycast' | 'conversion' | 'retarget' | 'debrisUpdate';
export type ImpactPart = 'pose' | 'search' | 'apply' | 'shell';

export interface FrameMetrics {
  stamp(): number;
  add(part: FramePart, milliseconds: number): void;
  value(part: FramePart): number;
  addZombie(part: ZombiePart, milliseconds: number): void;
  addImpact(part: ImpactPart, milliseconds:number):void;
  noteHit(removedCells:number):void;
  zombieValue(part: ZombiePart): number;
  addVacuum(part: VacuumPart, milliseconds: number): void;
  vacuumValue(part: VacuumPart): number;
  noteZombieUpdate(animated: boolean): void;
}

export type FrameSample={at:number;delta:number;cpu:number;parts:Record<FramePart,number>;
  impact:Record<ImpactPart,number>;hits:number;removed:number;physics:number;draws:number;gpu?:number;
  debris:number;physical:number;
  zombieParts:Record<ZombiePart,number>;zombieUpdated:number;zombieAnimated:number;
  vacuumParts:Record<VacuumPart,number>;
  enemies:number};
