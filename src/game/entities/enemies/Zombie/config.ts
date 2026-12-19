import { playerConfig } from '../../player/config';
import type { EnemyConfig } from '../Enemy';

export const zombieImportedVisualConfig = {
  models:{
    v1:`${import.meta.env.BASE_URL}assets/models/enemies/voxel-zombie`,
    v2:`${import.meta.env.BASE_URL}assets/models/enemies/voxel-zombie-v2`,
    chef:`${import.meta.env.BASE_URL}assets/models/enemies/voxel-zombie-chef`,
    tank:`${import.meta.env.BASE_URL}assets/models/enemies/voxel-zombie-tank`
  },
  walkerV2:{hitPatchSize:9, hitDepthLayers:2, idleDelaySeconds:.11, stepThresholdMps:.18, strikeSeconds:.2, fallenImpulseScale:.9},
  compactSkinDistanceMeters: 8,
  walkClip:'Run', sourceHeight:19, coreColorIndices:[9,10] as readonly number[],
  glbFacingYaw:0, voxFacingYaw:Math.PI,
  deathFragmentSpeed:1.35, deathFragmentLift:0.8,
  hitPatchSize:5, hitDepthLayers:1
} as const;

export type VoxelZombieConfig = Readonly<EnemyConfig & {width:number; depth:number; height:number; cell:number;
  collisionPadding:number;
  sightRange:number; sightAngle:number; proximityAwarenessRadius:number; alertedHearingRadius:number; wait:number;
  headStartRow:number;
  headTurnLimit:number; headTurnSpeed:number; headRetargetAngle:number;
  wallBreakRadius:number; wallBreakDamage:number; wallBreakPenetration:number;
  wallBreakDebrisVelocityScale:number;
  wallBreakWindup:number; wallBreakRecovery:number; wallBreakVisualRecovery:number;
  wallBreakLean:number; attackVisualRecovery:number;
  hitSlowSeconds:number; hitSlowFactor:number;
  deathFallSeconds:number; deathFallLean:number;
  attackLean:number;
}>;

export const zombieConfig: VoxelZombieConfig = {
  material:'hard', maxHealth:180, damage:10,
  hitSlowSeconds:0.15, hitSlowFactor:0.25,
  attackLean:Math.PI/7,
  deathFallSeconds:0.34, deathFallLean:-Math.PI*0.42,
  personalSpaceRadius:0.55, collisionPadding:0.06,
  chaseSpeed:playerConfig.runSpeed*0.7,
  sightRange:32, sightAngle:160, proximityAwarenessRadius:3, alertedHearingRadius:7, attackRange:1.3,
  windup:0.2, recovery:1.1, attackVisualRecovery:0.2, wait:0.9, thinkInterval:0.2,
  headTurnLimit:Math.PI/4, headTurnSpeed:5, headRetargetAngle:Math.PI/180,
  wallBreakRadius:0.65, wallBreakReach:1.55, wallBreakDamage:40, wallBreakPenetration:1,
  wallBreakDebrisVelocityScale:0.08,
  wallBreakWindup:0.25, wallBreakRecovery:0.9, wallBreakVisualRecovery:0.2,
  wallBreakLean:Math.PI/9,
  width:5, depth:3, height:9, headStartRow:6, cell:2/9
};
