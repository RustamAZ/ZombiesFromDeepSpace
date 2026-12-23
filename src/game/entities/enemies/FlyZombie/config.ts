import type { EnemyConfig } from '../Enemy';

// Distances in metres, speeds in m/s, timings in seconds.
export const flyZombieConfig = {
  material:'hard', shatterWhenFrozen:true, maxHealth:54, damage:8,
  chaseSpeed:3.6, personalSpaceRadius:.53, collisionPadding:.04,
  attackRange:7, windup:.42, recovery:1.55, thinkInterval:.2,
  hitSlowSeconds:.12, hitSlowFactor:.45,
  wallBreakReach:4.5, wallBreakDamage:35, wallBreakRadius:.63,
  wallBreakPenetration:1, wallBreakDebrisVelocityScale:.08,
  shot:{speed:8, radius:.115, range:10, color:'#90ff33'},
  deathFallSeconds:1,
  // Authored seconds in the Froxel animation. Windup can be tuned independently.
  spitClip:{release:.42, end:1.12},
  cell:.04, height:27, width:24, depth:22, hoverHeight:.96,
  // Head, hair and the upward stroke of the Fly clip, in voxel cells.
  flightTopCells:32, shotOriginHeightCells:7,
  hitRadius:.28, lethalHitRadius:.42, chipSize:.10,
  coreColorIndices:[9,10] as readonly number[],
  modelUrl:import.meta.env.BASE_URL+'assets/models/enemies/flying-zombie'
} satisfies EnemyConfig & Record<string,unknown>;

export type FlyZombieConfig = typeof flyZombieConfig & Pick<EnemyConfig,'elite'>;
