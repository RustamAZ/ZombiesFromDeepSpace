export const arcadeConfig={
  kind:'arcade',model:'arcade.glb',width:21.12,length:25.08,height:6.1,exitHeight:0,turretLimit:2,
  reachMeters:3.35,
  seat:{
    reachMeters:3.85,interactionRadiusMeters:2.05,promptOffsetMeters:1.3,visualRadiusMeters:3,
    intervalSeconds:1/12,capacity:60,chargeDelaySeconds:.33,rechargePerSecond:36,
    cooldownSeconds:2.5,rangeMeters:34,damage:32,spreadX:.272,spreadY:.142,
    traceSeconds:.104,turnRadiansPerPixel:.0022,eyeHeight:1.8675,eyeOffset:.777
  },
  claw:{
    price:1,slotCount:12,scale:.842,travelMetersPerSecond:1.05,grabRadiusMeters:.222,
    floor:1.292,left:-.83,right:.84,front:.46,back:-.39,
    descendSeconds:.68,riseSeconds:.62,returnSeconds:.85,dropSeconds:.75,
    chuteX:-.76,chuteZ:.397
  }
} as const;

export const plushKinds=['Panda','Moonbun','Cub','Bear','Alien','Mochi','Star','Bot'] as const;
export type Plush=typeof plushKinds[number];
export function plush(value:unknown):Plush|null {
  return plushKinds.find(id=>id===value) ?? null;
}
