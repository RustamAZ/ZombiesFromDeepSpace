export const barrelQuestConfig = {
  weight: 1, counts: [1, 2, 3], coins: [5, 10, 15], extraCoins: 2, hp: 100,
  hops: [1, 2], infectedChance: .5, zombieChance: .5,
  spawnRadiiMeters: [0, 1.25, 2, 3], playerClearanceMeters: 1.1
} as const;

/** Relative weights, coins per delivery (indexed by system jumps) and HP per unit. */
export const questConfig = {
  // Playtest override for every profile. Disable to restore the normal intro.
  testIncubatorFirst: true,
  // Intro sequence until the first successful incubator delivery on this profile.
  forceFirstBarrelAmbush: true,
  incubatorIntroOffer: 2,
  signalChance: 1,
  snailChance: .5,
  hops: [0, 1, 2],
  variants: {
    cargo: {
      weight: 1, counts: [1, 2, 3], coins: [5, 10, 15], extraCoins: 2, hp: 100,
      contents: ['potato', 'tomato', 'cabbage', 'steak'] as const
    },
    alien: {
      // One of four equally weighted deliveries when eligible.
      weight: 1, counts: [2], coins: [7, 13, 20], extraCoins: 0, hp: 100,
      colors: ['lime','purple'] as const
    },
    passenger: { weight: 1, counts: [1], coins: [7, 13, 20], extraCoins: 0, hp: 100 },
    barrels: barrelQuestConfig
  },
  playerShareRedirected: 0.1,
  noticeSeconds: 7
};

export type CargoType = typeof questConfig.variants.cargo.contents[number];
export type AlienColor = typeof questConfig.variants.alien.colors[number];
