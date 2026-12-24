import { playerConfig } from '../player/config';

/** Dimensions in metres, movement in m/s. Local waypoints [inward, across] at sector 5. */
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
  size:1.08,height:1.2,handScale:.255, wakeSeconds:0, hatchSeconds:1.65
};
const snailHeight = astronautHeight * .7;
export const snailConfig = { width: snailHeight * .86, height: snailHeight, speed: 1.55 };
export const passengerConfig = {
  width: astronautHeight * .58, height: astronautHeight, speed: 2.45, playerClearance: .87, arrival: .24,
  retreatSpeedMultiplier: 1.85, doorStepMeters: 1.45, roomInsetMeters: 2, stuckSeconds: 3,
  idleSeconds: 6, retrySeconds: .6, speechSeconds: 4, patrol: [[3,0],[4.4,2.1],[4,-2.3]]
};
