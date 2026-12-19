import { zombieConfig } from '../Zombie/config';
import { tomatoVisual } from './TomatoVisual';

// Distances in metres, speed in m/s, durations in seconds. Height includes the toque.
export const chefConfig={
  ...zombieConfig, cell:2.32/zombieConfig.height,
  maxHealth:144, damage:12, chaseSpeed:3.1,
  attackRange:8, windup:.56, recovery:1.75, attackVisualRecovery:.42,
  wallBreakReach:4, wallBreakDamage:30,
  release:{height:1.11,side:.33,forward:.58},
  shot:{speed:8.5,range:11,radius:.135,color:'#c0b9ba',createMesh:tomatoVisual}
};
