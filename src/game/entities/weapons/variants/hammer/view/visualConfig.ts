export const hammerVisualConfig = {
  assetUrl: `${import.meta.env.BASE_URL}assets/models/repair_hammer_mk1.glb`,
  indicatorMaterial: 'RH_EmissiveCyan_52F5FF',
  scale: { x: 0.85, y: 0.92, z: 0.78 },
  modelYawRadians: 0,
  directLightIntensity: 0.9,
  glowIntensity: 0.35,
  emissionIntensity: 0.9,
  swingDurationSeconds: 0.34,
  swingPivotModelY: -0.26,
  strikePitchRadians: 28 * Math.PI / 180,
  strikeAimRadians: 6 * Math.PI / 180,
  position: { x: 0.28, y: -0.34, z: 0.51 },
  rotation: { x: -5 * Math.PI / 180, y: -81 * Math.PI / 180, z: 0 }
} as const;
