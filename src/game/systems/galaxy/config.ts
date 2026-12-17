export const galaxyConfig = {
  minPlanets: 4, maxPlanets: 7,
  // Anchor points as percentages of the sector chart.
  anchors: [[13,47],[33,19],[32,74],[74,47],[59,19],[58,74],[46,46]],
  jitterPercent: 2.4,
  systemNames: ['VEGA','ARGO','KEPLER','RIGEL','NOVA','ORION','ALEPH','PULSAR','LYRA','ATLAS'],
  planetNames: ['TERRA','LUMI','NIX','SOLA','REYA','TAU','AURA','ION','KORA','ZUMA','HELIOS','ECHO','MIRA','IRIS','RUNA','POLARIS'],
  planetTypes: ['ocean','lava','ice','desert','jungle','moon','giant','amethyst','coral','storm'],
  contracts: ['clear','survive','siege','hunt'],
  moduleChance: .2,
} as const;

export type PlanetType = typeof galaxyConfig.planetTypes[number];
export type Contract = typeof galaxyConfig.contracts[number];
