export const galaxyConfig = {
  minPlanets: 6, maxPlanets: 9,
  // Anchor points as percentages of the sector chart.
  anchors: [[10,46],[29,16],[29,76],[48,46],[68,16],[68,76],[29,46],[48,16],[48,76]],
  jitterPercent: 1.2,
  systemNames: ['VEGA','ARGO','KEPLER','RIGEL','NOVA','ORION','ALEPH','PULSAR','LYRA','ATLAS'],
  planetNames: ['TERRA','LUMI','NIX','SOLA','REYA','TAU','AURA','ION','KORA','ZUMA','HELIOS','ECHO','MIRA','IRIS','RUNA','POLARIS','SOL','KAI','ORIS','ASTRA'],
  planetTypes: ['ocean','lava','ice','desert','jungle','moon','giant','amethyst','coral','storm'],
  contracts: ['clear','survive','siege','hunt'],
  guaranteedModuleSystems: 1,
  moduleChancePerSystem: .5,
  mirrorChance: .5,
  exitBonuses: ['core','player'],
  riskChance: .32,
  hubShortcutChance: .55,
  gateViaMiddleChance: .6,
  secondBranchLinkChance: .65,
  recoveryFraction: .25,
  // Pools are sampled uniformly. Repeat a number to increase its weight.
  difficultyByRooms: [
    {rest:[1],   main:[1],   risk:[2], diamond:false},
    {rest:[1],   main:[2],   risk:[3], diamond:false},
    {rest:[1,2], main:[2,3], risk:[4], diamond:false},
    {rest:[1,2], main:[3,4], risk:[5], diamond:false},
    {rest:[1,2], main:[3,4], risk:[5], diamond:true},
    {rest:[1,2], main:[3,4], risk:[5], diamond:true}
  ],
} as const;

export type PlanetType = typeof galaxyConfig.planetTypes[number];
export type Contract = typeof galaxyConfig.contracts[number];
