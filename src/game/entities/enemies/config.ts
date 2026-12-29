import type { EnemyConfig } from './Enemy';

export const zombieVoiceIntervalSeconds = 3;

export const eliteConfig = {
  scale: 1.2,
  shatterWhenFrozen: true,
  healthMultiplier: 2,
  damageMultiplier: 1.5,
  speedMultiplier: .85
} as const;

// Scale the voxel cell, keeping the rig, hit volumes and debris in the same space.
export function eliteVariant<T extends EnemyConfig & {cell:number; wallBreakDamage:number}>(base:T) {
  return {
    ...base, elite:true,
    shatterWhenFrozen:base.shatterWhenFrozen && eliteConfig.shatterWhenFrozen,
    maxHealth:base.maxHealth*eliteConfig.healthMultiplier,
    cell:base.cell*eliteConfig.scale,
    personalSpaceRadius:base.personalSpaceRadius*eliteConfig.scale,
    damage:Math.round(base.damage*eliteConfig.damageMultiplier),
    wallBreakDamage:Math.round(base.wallBreakDamage*eliteConfig.damageMultiplier),
    chaseSpeed:base.chaseSpeed*eliteConfig.speedMultiplier
  };
}
