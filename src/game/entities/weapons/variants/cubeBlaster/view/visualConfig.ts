export const blasterVisualConfig = {
  assetUrl: `${import.meta.env.BASE_URL}assets/models/blaster_reference_v19.glb`,
  muzzleNode: 'BlasterV19_Muzzle',
  indicatorMaterial: 'Blaster_Indicator',
  plasmaMaterial: 'Blaster_Plasma',
  scale: 0.32,
  modelYawRadians: 0,
  directLightIntensity: 0.72,
  glowIntensity: 0.35,
  idleEmissionIntensity: 0.9,
  shotEmissionBoost: 1.1,
  position: { x: 0.31, y: -0.25, z: 0.54 },
  rotation: { x: 0, y: -0.24, z: 0 }
} as const;
