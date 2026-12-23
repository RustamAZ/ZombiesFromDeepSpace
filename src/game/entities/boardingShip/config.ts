export const boardingShipConfig = {
  variantsPerFamily: 3,
  cabinDepthMeters: 5.6,
  jointOffset: 5.65,
  sillHeight: .58,
  boardingSideOffset: 3.55,
  leafTravel: 2.2,
  approachSeconds: 12,
  sealSeconds: .9,
  departureSeconds: 6,
  // Distances in metres relative to the window and the docking collar.
  windowClearance: 24,
  runUp: 30,
  turnRadius: 16,
  standOff: 8,
  lateralSeconds: 1.6,
  departureDistance: 78
} as const;
