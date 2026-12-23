export const storageConfig = {
  kind:'ammoStorage', model: 'ammo-storage.glb?v=aa35062a', width:18.36, length:17.7, exitHeight:-2, turretLimit:2,
  // Metres relative to the origin of the Blender scene, converted to Y-up.
  modelOffsetZ:-.85, turretX:3.26, turretZ:-4.05, startingTurretSlots:[0],
  barricadeXZ:[[-6.14,5.04],[6.14,5.04],[-2.88,2.25],[0,2.25],[2.88,2.25]],
  // Interaction ranges in metres. Prices in run coins, health in HP.
  reach:3.2, placementReach:5,
  soda:{price:15,waves:3,bonusPercent:30,dispenseSeconds:58/24,aimRadiusMeters:.6},
  bench:{price:4,health:200,aimRadiusMeters:1.12,kitAimRadiusMeters:.52,
    slotHeightMeters:.45,slotRadiusMeters:1.25,enemyClearanceX:2.2,enemyClearanceZ:1.15,
    droppedHeightMeters:.22,droppedScale:.36,previewOpacity:.53},
  conveyor:{health:180,repairPrice:6,priority:10,visualRadiusMeters:5,aimRadiusMeters:.85,
    visibilityHeight:2,visibilityRadius:.76,targetHeight:1.1,approachMeters:.95}
} as const;
