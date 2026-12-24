import type { PlanetType } from '../../galaxy/config';

export type SpaceEnvironmentConfig = {
  readonly position: readonly [number, number, number];
  readonly diameter: number;
  readonly scale: readonly [number, number, number];
  readonly segments: number;
  readonly angularSpeed: number;
};

export const spaceEnvironmentConfig: SpaceEnvironmentConfig = {
  position: [0, 0, 21],
  diameter: 240,
  scale: [1.25, 0.72, 1.25],
  segments: 32,
  angularSpeed: 0.0065
};

// Colours from the zenith down to the glow below the ship's horizon.
export const skyPalettes = {
  black:  ['#000000', '#000000', '#000000'],
  violet: ['#020330', '#160f6a', '#8e36df'],
  rifts:  ['#020320', '#0a0c30', '#321b59'],
  lagoon: ['#010b20', '#042444', '#057681'],
  dusk:   ['#0a0526', '#2c144e', '#943d68'],
  cobalt: ['#020720', '#091c48', '#2454a2']
} as const;

// Each channel in the star texture adds a layer of more distant stars.
export const starLayers = { sparse: 380, medium: 620, dense: 1450 } as const;
export const orbitSkies = {
  ocean:    ['violet', 'medium'],
  lava:     ['dusk',   'dense'],
  ice:      ['cobalt', 'sparse'],
  desert:   ['black',  'dense'],
  jungle:   ['lagoon', 'medium'],
  moon:     ['black',  'sparse'],
  giant:    ['violet', 'sparse'],
  amethyst: ['rifts',  'medium', 0.20],
  coral:    ['dusk',   'medium'],
  storm:    ['rifts',  'dense', 0.04]
} as const satisfies Record<PlanetType, [keyof typeof skyPalettes, keyof typeof starLayers, riftOffset?: number]>;

// Relative to the reactor, outside the port-side window (sector 6).
export const orbitConfig = {
  distanceMeters: 90,
  heightMeters: 12.2,
  radiusMeters: 13,
  driftMeters: 11,
  verticalDriftMeters: 1.25,
  driftPeriodSeconds: 340,
  rotationPeriodSeconds: 135,
  satellites: [
    { radiusMeters: 1.8, orbitMeters: 26, periodSeconds: 83, tilt: .42, phase: .38 },
    { radiusMeters: 1.22, orbitMeters: 32, periodSeconds: 118, tilt: .25, phase: 3.6 }
  ]
} as const;
