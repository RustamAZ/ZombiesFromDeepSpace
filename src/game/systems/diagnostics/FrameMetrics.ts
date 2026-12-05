export type FramePart = 'player' | 'heldItem' | 'projectiles' | 'zombieLogic' | 'zombieVisual' |
  'turretLogic' | 'turretVisual' | 'world' | 'ui' | 'render';
export type ZombiePart = 'visibility' | 'target' | 'controller' | 'pathBuild' | 'sight' | 'crowd' | 'combat' |
  'limbPose' | 'bodyPose' | 'death' | 'damage' | 'prepare' | 'spawn';
export type VacuumPart = 'search' | 'raycast' | 'conversion' | 'retarget' | 'debrisUpdate';

export interface FrameMetrics {
  stamp(): number;
  add(part: FramePart, milliseconds: number): void;
  value(part: FramePart): number;
  addZombie(part: ZombiePart, milliseconds: number): void;
  zombieValue(part: ZombiePart): number;
  addVacuum(part: VacuumPart, milliseconds: number): void;
  vacuumValue(part: VacuumPart): number;
  noteZombieUpdate(animated: boolean): void;
}
