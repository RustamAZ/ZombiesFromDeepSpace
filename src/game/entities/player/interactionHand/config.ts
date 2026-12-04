export const interactionHandConfig = {
  assetUrl: `${import.meta.env.BASE_URL}assets/models/janitor_hand_interaction.glb`,
  scale: 2.075,
  modelYawRadians: Math.PI,
  directLightIntensity: 0.72,
  position: { x: -0.40, y: -0.27, z: 1.26 },
  rotation: { x: -52 * Math.PI / 180, y: -167 * Math.PI / 180,
    z: -20 * Math.PI / 180 },
  maxTargetZOffsetRadians: 15 * Math.PI / 180,
  extendSeconds: 0.25,
  pressHoldSeconds: 0.12,
  retractSeconds: 0.30,
  retractOffset: { x: -0.07, y: -0.65, z: -0.45 }
} as const;

export const vacuumButtonHandConfig = {
  ...interactionHandConfig,
  assetUrl: `${import.meta.env.BASE_URL}assets/models/janitor_hand_vacuum_button.glb`,
  scale: 3.375,
  // These are the coordinates at the end of the reach, before the hand retracts.
  position: { x: 0.39, y: -0.73, z: 1.81 },
  rotation: { x: -63.5 * Math.PI / 180, y: -137 * Math.PI / 180,
    z: 3 * Math.PI / 180 },
  renderingGroupId: 2,
  autoAlignToTarget: false
} as const;
