/** Dimensions in metres, movement in m/s. Local waypoints [inward, across] at sector 5. */
const crateWidth = 1.36;
export const parcelConfig = {
  size: crateWidth, depth: crateWidth * 26/32, height: crateWidth * 26/32,
  pickupRange: 3, pickupRadius: .7, handScale: .24
};
export const snailConfig = { width: .71, height: .85, speed: 1.55 };
export const passengerConfig = {
  width: .66, height: 1.16, speed: 2.45, playerClearance: .87, arrival: .24,
  idleSeconds: 6, retrySeconds: .6, speechSeconds: 4, patrol: [[3,0],[4.4,2.1],[4,-2.3]]
};
