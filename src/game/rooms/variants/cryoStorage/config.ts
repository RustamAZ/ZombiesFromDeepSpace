import { moduleHalfWidth } from '../../../levels/layout/workshopLayout';

export const cryoConfig={
  // Use the hull with full-depth door reveals even when the previous GLB is cached.
  kind:'cryoStorage',model:'cryo-storage.glb?v=fbb65190',inspectionWindow:true,
  width:20,narrowWidth:11,length:20,height:5.5,exitHeight:0,turretLimit:4,
  reach:3.2,
  generator:{health:150,repairPrice:8,priority:10,halfWidth:1.81,height:2.8,visualRadiusMeters:4},
  frostCola:{price:15,waves:3,bonusPercent:30},
  // Exposure thresholds are measured from entry into the active room.
  enemies:{lightSeconds:1,mediumSeconds:2,iceSeconds:3,lightSpeed:.75,mediumSpeed:.45,
    frozenSeconds:2,thawedSeconds:1},
  player:{
    idle:{speedMultiplier:1,frostOpacity:.22,shiver:{intervalSeconds:4.5,durationSeconds:.46,strength:.45}},
    active:{speedMultiplier:.5,frostOpacity:.92,shiver:{intervalSeconds:2.8,durationSeconds:.62,strength:1}},
    damage:3,intervalSeconds:1}
} as const;

export const wallSlope=(cryoConfig.width-cryoConfig.narrowWidth)/(2*cryoConfig.length);
export const halfWidthAt=(z:number)=>moduleHalfWidth(cryoConfig,z);
