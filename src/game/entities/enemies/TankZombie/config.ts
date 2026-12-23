import { zombieConfig } from '../Zombie/config';

// Shield and body share HP. The remaining plate falls off at this fraction of max HP.
export const tankConfig={
  ...zombieConfig,cell:2.28/zombieConfig.height,
  maxHealth:450, shatterWhenFrozen:true, shieldBreakFraction:.5,
  damage:20, chaseSpeed:2.35, hitSlowFactor:.65,
  attackRange:1.55, windup:.44, recovery:1.35, attackVisualRecovery:.34,
  wallBreakWindup:.44, wallBreakDamage:65, wallBreakRecovery:1.15
};
