export const arcadeConfig={
  kind:'arcade',model:'arcade.glb?v=270005cf',width:21.12,length:25.08,height:6.1,exitHeight:0,turretLimit:2,
  decorClearanceMeters:.06,
  reachMeters:3.35,
  seat:{
    reachMeters:3.85,interactionRadiusMeters:2.05,promptOffsetMeters:1.3,visualRadiusMeters:3,
    intervalSeconds:1/12,capacity:60,chargeDelaySeconds:.33,rechargePerSecond:36,
    cooldownSeconds:2.5,rangeMeters:34,damage:16,spreadX:.272,spreadY:.142,
    // Each shot fires a central ray and weaker peripheral rays.
    raysPerShot:3, energyPerShot:1, sideDamageMultiplier:.3,
    centralSpreadX:.025, sideVerticalBias:.08, penetration:.35, impactRadius:.17, knockbackSpeed:5,
    minPitchRadians:-.32, maxPitchRadians:.39, fovRadians:1.29, maxCatchUpSeconds:.05,
    traceSeconds:.104,turnRadiansPerPixel:.0022,eyeHeight:1.8675,eyeOffset:.777,
    servoSoundEnabled:true,servoTurnThresholdRadians:.012,servoDirectionChangeRadians:Math.PI/3,servoRestSeconds:.16
  },
  claw:{
    aimRadiusMeters:1.52, trophyAimRadiusMeters:.386, noFundsSeconds:1.3,
    price:1,slotCount:12,scale:.842,travelMetersPerSecond:1.05,
    pile:{copiesPerKind:3,massKg:.32,restitution:.15,friction:.64,angularDamping:.56,
      pushRadiusMeters:.54,pushLiftMeters:.15,impulse:.11},
    grabRadiusMeters:.198,toyMarkerRadiusMeters:.142,pickupRadiusMeters:.38,
    floor:1.292,left:-1.38,right:1.39,front:.46,back:-.39,
    caseWidthMeters:3.69,glassHalfWidthMeters:1.67,
    approachSeconds:.5,eyeHeightMeters:2.54,eyeDistanceMeters:3.65,pitchRadians:.079,fovRadians:1.15,
    tiltRadians:.44,stickResponsePerSecond:18,pressDepthMeters:.075,pressSeconds:.28,
    descendSeconds:.68,riseSeconds:.62,returnSeconds:.85,dropSeconds:.75,
    chuteX:-1.31,chuteZ:.397
  }
} as const;

export const plushKinds=['Panda','Moonbun','Cub','Bear','Alien','Mochi','Star','Bot'] as const;
export type Plush=typeof plushKinds[number];
export function plush(value:unknown):Plush|null {
  return plushKinds.find(id=>id===value) ?? null;
}
