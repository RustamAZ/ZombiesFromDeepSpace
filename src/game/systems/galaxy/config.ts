export const galaxyConfig = {
  minPlanets: 6, maxPlanets: 9,
  // Anchor points as percentages of the sector chart.
  anchors: [[10,46],[29,16],[29,76],[48,46],[68,16],[68,76],[29,46],[48,16],[48,76]],
  jitterPercent: 1.2,
  systemNames: ['VEGA','ARGO','KEPLER','RIGEL','NOVA','ORION','ALEPH','PULSAR','LYRA','ATLAS'],
  planetNames: ['TERRA','LUMI','NIX','SOLA','REYA','TAU','AURA','ION','KORA','ZUMA','HELIOS','ECHO','MIRA','IRIS','RUNA','POLARIS','SOL','KAI','ORIS','ASTRA'],
  planetTypes: ['ocean','lava','ice','desert','jungle','moon','giant','amethyst','coral','storm'],
  contracts: ['clear','survive','siege','hunt'],
  moduleChancePerSystem: .5,
  lethalGateChance: .3,
  recoveryFraction: .25,
  // One row per ship size, including the reactor. Ids refer to contract ranks.
  difficultyByRooms: [
    {farm:1, normal:[2], challenge:[3], lethal:0},
    {farm:3, normal:[4], challenge:[5], lethal:6},
    {farm:4, normal:[5], challenge:[6,6,7], lethal:0},
    {farm:5, normal:[6,7], challenge:[8], lethal:9},
    {farm:7, normal:[8], challenge:[9], lethal:10},
    {farm:7, normal:[8], challenge:[9], lethal:10}
  ],
} as const;

export type PlanetType = typeof galaxyConfig.planetTypes[number];
export type Contract = typeof galaxyConfig.contracts[number];
