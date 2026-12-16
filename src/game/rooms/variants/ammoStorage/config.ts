export const storageConfig = {
  kind:'ammoStorage', model: 'ammo-storage.glb?v=fb8270f5', width:18.36, length:17.7, exitHeight:-2, turretLimit:2,
  // Metres relative to the origin of the Blender scene, converted to Y-up.
  modelOffsetZ:-.85, turretX:3.26, turretZ:-4.05,
  barricadeXZ:[[-6.14,5.04],[6.14,5.04],[-2.88,2.25],[0,2.25],[2.88,2.25]],
  // Interaction ranges in metres. Prices in run coins, health in HP.
  reach:3.2, placementReach:5,
  soda:{price:15,waves:3,bonusPercent:30},
  bench:{price:4,health:200},
  conveyor:{health:180,repairPrice:6,priority:10,visualRadiusMeters:5}
} as const;
