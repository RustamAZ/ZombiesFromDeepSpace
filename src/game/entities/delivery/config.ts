import { playerConfig } from '../player/config';

/** Dimensions in metres, movement in m/s. */
const crateWidth = 1.36;
export const parcelConfig = {
  size: crateWidth, depth: crateWidth * 26/32, height: crateWidth * 26/32,
  pickupRange: 3, pickupRadius: .7, handScale: .24
};
const astronautHeight = playerConfig.bodyHeight;
export const alienConfig = {
  width:astronautHeight*.64, height:astronautHeight, speed:2.45,
  strideMeters:1.04, limeHeightRatio:.84
};
export const incubatorConfig = {
  size:1.08,height:1.2,handScale:.255, incubationMs:24*60*60*1000, hatchSeconds:1.65
};
const snailHeight = astronautHeight * .7;
export const snailConfig = { width: snailHeight * .86, height: snailHeight, speed: 1.55 };
export const passengerConfig = {
  width: astronautHeight * .58, height: astronautHeight, speed: 2.45, playerClearance: .87, arrival: .24,
  retreatSpeedMultiplier: 1.85, doorStepMeters: 1.45, roomInsetMeters: 2, stuckSeconds: 3,
  idleSeconds: 6, retrySeconds: .6, speechSeconds: 4,
  dockInsetMeters: 3,
  stroll: {
    idleVariationSeconds: 2, minLocalStops: 1, maxLocalStops: 3,
    minStepMeters: 3.5, recentStops: 3, revisitRadiusMeters: 2.8, attempts: 20,
    dockHalfWidthMeters: 2.6, dockDepthVariationMeters: 1.35, dockMinStepMeters: 1.6
  }
};
