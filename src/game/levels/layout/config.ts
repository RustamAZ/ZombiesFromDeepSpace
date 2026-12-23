// Metres, radians. Reactor-based maps inherit these settings unless overridden.
export const reactorDefaults = {
  playerSpawn: [0, 0.01, 6.4] as [number,number,number],
  playerSpawnYaw: Math.PI, turretYaw:Math.PI/4, turretLevel:1, fullyLoaded:true,
  startingCoins:100, maxPathBuildsPerFrame:2
} as const;
