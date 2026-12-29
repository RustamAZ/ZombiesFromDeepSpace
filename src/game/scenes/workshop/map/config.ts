// Reactor wall fixtures in metres. Across is measured from the sector centre.
export const reactorFixtures = {
  clearance: 0.10,
  passageSillOverhang: 0.017,
  column: { width: 0.98, depth: 0.52 },
  console: { across: -1.22, width: 3.84, depth: 1.65, height: 3.2 },
  shopPanel: { across: 1.38, width: 1.36, depth: 0.41, height: 2.6 },
  airlockPanel: { across: 2.79, width: 1.32, depth: 0.60, height: 2.6 },
} as const;
