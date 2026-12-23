/** Relative weights, coins per delivery (indexed by system jumps) and HP per unit. */
export const questConfig = {
  signalChance: 1,
  snailChance: .5,
  hops: [0, 1, 2],
  variants: {
    cargo: {
      weight: 1, counts: [1, 2, 3], coins: [5, 10, 15], extraCoins: 2, hp: 100,
      contents: ['potato', 'tomato', 'cabbage', 'steak'] as const
    },
    passenger: { weight: 1, counts: [1], coins: [7, 13, 20], extraCoins: 0, hp: 100 }
  },
  playerShareRedirected: 0.1,
  noticeSeconds: 7
};

export type CargoType = typeof questConfig.variants.cargo.contents[number];
