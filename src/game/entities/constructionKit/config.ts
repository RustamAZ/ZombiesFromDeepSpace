export const constructionKitConfig = {
  size: 0.75,           // metres, matching the Mk.1 kit
  mass: 2,              // kilograms
  friction: 0.55,
  restitution: 0.12,
  outletClearance: 0.055,
  ejectionSpeed: 2.1,   // metres per second into the room
  ejectionSpin: 0.8     // radians per second
} as const;
