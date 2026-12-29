export const greenhouseConfig = {
  kind:'greenhouse', model:'greenhouse.glb', width:18, length:24, exitHeight:0, turretLimit:4,
  reach:3.2,
  soda:{price:15,waves:3,bonusPercent:100,dispenseSeconds:58/24,aimRadiusMeters:.6},
  planter:{
    health:20, priority:10, repairPrice:6,
    // Completed waves since planting, in PlantSlot order.
    initialAges:[2,1,0,2,1,0],
    // From the core looking outward, each side is indexed far to near. Null means broken.
    dockedAges:[null,0,null, 1,null,2],
    formingAfter:1, ripeAfter:2,
    visibilityHeight:1.6, visibilityRadius:.8, targetHeight:.96, approachMeters:1.65,
    repairHeightMeters:.42, aimRadiusMeters:1.04,
    hitReactionSeconds:.48
  },
  fruit:{
    displayName:'Тыква', damage:144, radius:4.2, cooldownSeconds:.45,
    // The explosion follows the fuse sound at 2.454 s from release.
    flight:{speed:11,lift:2.4,gravity:17,radius:.24,bounce:.32,maxBounces:2,delayAfterThrow:2.454}
  }
} as const;
