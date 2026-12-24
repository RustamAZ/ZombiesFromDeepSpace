export const blasterVisualConfig = {
  assetUrl: `${import.meta.env.BASE_URL}assets/models/soap-sprayer.glb`,
  muzzleNode: 'Spray_Muzzle',
  indicatorMaterial: 'Blaster_Indicator',
  plasmaMaterial: 'Blaster_Plasma',
  scale: 1,
  modelYawRadians: 0,
  directLightIntensity: 0.9,
  glowIntensity: 0.35,
  idleEmissionIntensity: 0.9,
  shotEmissionBoost: 1.1,
  position: { x: 0.34, y: -0.17, z: 0.65 },
  rotation: { x: Math.PI / 180, y: -3.5 * Math.PI / 180, z: 0 }
} as const;
