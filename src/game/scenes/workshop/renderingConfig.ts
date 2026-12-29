export const renderingConfig={
  maxDevicePixelRatio:2,
  passage: { lengthMeters:5, widthMeters:4.2, heightMeters:3, lockedPulseHz:1.2 },
  dockingShake: {
    shuttleScale: .7,
    approach: { frequencyHz: 8, liftMeters: .004, pitchRadians: .0016 },
    contact: { durationSeconds: .48, frequencyHz: 5, liftMeters: .027, pitchRadians: .009 }
  },
  anisotropy:8, anisotropyMinWidth:1024,
  clearColor:[.28,.54,.55,1],
  sky:{direction:[-.1,1,-.2],intensity:.95,groundColor:[.36,.43,.45]},
  sun:{direction:[.52,-.85,.48],intensity:.65}
} as const;
