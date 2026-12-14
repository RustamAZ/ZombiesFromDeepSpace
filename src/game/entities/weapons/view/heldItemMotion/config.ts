export const heldItemMotionConfig = {
  bobFrequencyHz: 2.2,
  riseSeconds: 0.16,
  fallSeconds: 0.26,
  sideAmplitude: 0.012,
  verticalAmplitude: 0.018,
  forwardAmplitude: 0.008,
  rollAmplitudeRadians: 0.014,
  pitchAmplitudeRadians: 0.008
} as const;

export interface Shiver {
  intervalSeconds:number;
  durationSeconds:number;
  strength:number;
}

export const shiverConfig = {
  initialDelaySeconds:.45,
  frequencyHz:8.5,
  sideMeters:.004,
  verticalMeters:.005,
  pitchRadians:.007,
  rollRadians:.014
} as const;
