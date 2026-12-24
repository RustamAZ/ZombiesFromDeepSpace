import { barrelQuestConfig } from './config';

export type BarrelContents = 'safe' | 'zombie';

/** Roll once per shipment, before any barrels are inspected or moved. */
export function generateBarrelQuest(random = Math.random, infected = random() < barrelQuestConfig.infectedChance) {
  const { counts, zombieChance } = barrelQuestConfig;
  const count = counts[Math.floor(random() * counts.length)];
  const barrels = Array.from({ length: count }, (): BarrelContents =>
    infected && random() < zombieChance ? 'zombie' : 'safe');
  return { kind: 'barrels', barrels } as const;
}
