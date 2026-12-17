export const contractConfig = {
  firstCountdownSeconds: 45,
  nextCountdownSeconds: 20,
  cleanupPercent: 95,
  freeEscapes: 1,
  ranks: [
    { counts: [5, 8, 12], hp: 1, damage: 1, eliteWaves: [], coins: [25,40] },
    { counts: [8, 12, 16, 20], hp: 1.2, damage: 1.15, eliteWaves: [4], coins: [50,70] },
    { counts: [12, 16, 20, 25, 30], hp: 1.5, damage: 1.3, eliteWaves: [3,5], coins: [80,110] }
  ]
} as const;

export const roomKinds = ['arcade','canteen','ammoStorage','greenhouse','cryoStorage'] as const;
export type RoomKind = typeof roomKinds[number];
