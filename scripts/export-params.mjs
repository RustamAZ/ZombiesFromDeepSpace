import { roomParams } from './balance/room-params.mjs';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { Vector3 } from '@babylonjs/core';
import { createServer } from 'vite';
import { doorBenchmark } from './balance/door-benchmark.mjs';

// Explicit allowlist. Models, input, pathfinding and editor overrides stay out of ML data.
const server = await createServer({
  configFile:false, logLevel:'error', appType:'custom', optimizeDeps:{noDiscovery:true},
  server:{middlewareMode:true,watch:null,ws:false}
});
const load = name => server.ssrLoadModule('/src/game/'+name+'.ts');
const config = name => load(name+'/config');
const pick = (source,...keys) => Object.fromEntries(keys.map(key=>{
  assert.ok(source[key] !== undefined, 'Missing parameter '+key);
  return [key,source[key]];
}));
const round = value => Number(value.toFixed(6));

function enemyStats(cfg) {
  const attack = (damage,range,windup,recovery) => ({
    damage, rangeMeters:range, windupSeconds:windup, recoverySeconds:recovery,
    intervalSeconds:round(windup+recovery)
  });
  return {
    maxHealth:cfg.maxHealth, speedMps:cfg.chaseSpeed,
    ...pick(cfg,'material','thinkInterval','deathFallSeconds','personalSpaceRadius','collisionPadding',
      'hitSlowSeconds','hitSlowFactor','shatterWhenFrozen'),
    sizeMeters:{width:cfg.cell*cfg.width,height:cfg.cell*cfg.height,depth:cfg.cell*cfg.depth},
    voxelSizeMeters:cfg.cell,
    ...(cfg.hoverHeight!==undefined && {hoverHeightMeters:cfg.hoverHeight,
      ...pick(cfg,'flightTopCells','shotOriginHeightCells','hitRadius','lethalHitRadius')}),
    ...(cfg.sightRange!==undefined && pick(cfg,'sightRange','sightAngle','proximityAwarenessRadius','alertedHearingRadius')),
    ...(cfg.shieldBreakFraction!==undefined && {shieldBreakFraction:cfg.shieldBreakFraction}),
    attack:attack(cfg.damage,cfg.attackRange,cfg.windup,cfg.recovery),
    obstacleAttack:{
      ...attack(cfg.wallBreakDamage,cfg.wallBreakReach,
        cfg.shot ? cfg.windup : cfg.wallBreakWindup, cfg.shot ? cfg.recovery : cfg.wallBreakRecovery),
      radiusMeters:cfg.wallBreakRadius, penetration:cfg.wallBreakPenetration
    },
    ...(cfg.shot && {projectile:{speedMps:cfg.shot.speed,rangeMeters:cfg.shot.range,radiusMeters:cfg.shot.radius}})
  };
}

function projectile(cfg) {
  return {
    damage:cfg.damage, speedMps:cfg.speedUnitsPerSecond, rangeMeters:cfg.range,
    cubeSizeMeters:cfg.cubeSize, impactRadiusMeters:cfg.impactRadius, penetration:cfg.penetration,
    ...(cfg.blastRadius!==undefined && {blastRadiusMeters:cfg.blastRadius})
  };
}

async function snapshot() {
  const { campaignStart, shipModules } = await config('levels/campaign');
  const sockets = JSON.parse(await readFile(new URL('../src/game/levels/thirdLevel/reactorSockets.json',import.meta.url),'utf8'));
  const { simulationConfig } = await config('scenes/workshop');
  const { vacuumConfig:vacuum } = await config('entities/weapons/variants/vacuum');
  const { trashAirlockConfig:airlock, airlockDoorConfig } = await config('entities/airlock');
  const { boardingShipConfig:ship } = await config('entities/boardingShip');
  const { coinConfig } = await config('entities/coins');
  const { parcelConfig, passengerConfig } = await config('entities/delivery');
  const { dockConfig } = await config('entities/deliveryDock');
  const { barricadeConfig } = await config('entities/barricades');
  const { interactionConfig, boxDropConfig } = await config('systems/interaction');
  const { shooterDebrisConfig:debris, voxelPhysics, projectileDebrisResponse } = await load('systems/destruction/destructionConfig');
  const { recoveryConfig } = await config('systems/moduleRecovery');
  const { patterns } = await load('systems/contracts/armies/patterns');
  const { legacyAttacks } = await load('systems/contracts/legacy');
  const { reactorDefaults } = await config('levels/layout');
  const { playerConfig:player } = await config('entities/player');
  const { coreConfig } = await config('entities/core');
  const { cubeBlasterConfig:blaster } = await config('entities/weapons/variants/cubeBlaster');
  const { hammerConfig:hammer, hammerAim } = await config('entities/weapons/variants/hammer');
  const { cubeProjectileConfig } = await config('entities/projectiles/variants/cubeProjectile');
  const { cubeTurretConfig:turret } = await config('entities/turrets/variants/cubeTurret');
  const { ammoCrateConfig:crate } = await config('entities/ammo');
  const { buildingConfig } = await config('systems/building');
  const { economyConfig:money, profitTargets, introTargets } = await config('systems/economy');
  const { contractConfig:contracts, attacks, scenarios, enemyKinds, roomKinds } = await config('systems/contracts');
  const { questConfig } = await config('systems/quests');
  const { galaxyConfig:galaxy } = await config('systems/galaxy');
  const waves = await config('systems/waves');
  const { slidingDoorConfig:door } = await config('entities/doors');
  const { doorWidth, cellSpacing, halfRoom } = await load('levels/layout/workshopLayout');
  const { ammoStorage, cryoStorage, greenhouse, arcade, canteen } = shipModules;
  const { eliteConfig, eliteVariant } = await config('entities/enemies');
  const { targetingConfig, approachConfig } = await load('entities/enemies/targetingConfig');
  const names = {Zombie:'zombieConfig', ChefZombie:'chefConfig', FlyZombie:'flyZombieConfig', TankZombie:'tankConfig'};
  const variants = {}, enemies = {}, eliteEnemies = {}, barricadeHits = {};
  for (const kind of enemyKinds) {
    const normal = (await config('entities/enemies/'+kind))[names[kind]];
    const elite = eliteVariant(normal);
    variants[kind] = {normal,elite};
    enemies[kind] = enemyStats(normal);
    eliteEnemies[kind] = enemyStats(elite);
    barricadeHits[kind] = {
      normal: Math.ceil(ammoStorage.bench.health/normal.wallBreakDamage),
      elite: Math.ceil(ammoStorage.bench.health/elite.wallBreakDamage)
    };
  }
  const benchmark = await doorBenchmark(load,variants);
  const { contractWaves } = await load('systems/contracts/ContractWaves');
  const { defaultBudget, forecast, rewardRange, waveBudget } = await load('systems/economy/PlanetEconomy');
  const { economyRoles } = await load('systems/galaxy/GalaxyTravel');
  // Fixed comparison point, independent of the player's saves and inventory.
  const seed = 42;
  const byScenario = Object.fromEntries(attacks.map(attack=>{
    const { scenario } = attack;
    const waveBudgets = contractWaves(scenario,seed).map(waveBudget);
    const { rows, ammo, ammoCost, crates, income, reserve, net } = forecast(waveBudgets,defaultBudget(scenario));
    const rewardRanges = Object.fromEntries(economyRoles(attack).map(role=>[role,rewardRange(scenario,role,seed)]));
    return [scenario,{
      waves:rows.map((row,i)=>({...waveBudgets[i],...pick(row,'shots','coins','repair','boxes'),net:round(row.net)})),
      ammo, ammoCost:round(ammoCost), crates, income, reserve, net:round(net), rewardRanges
    }];
  }));
  const levels = turret.levels.map((level,i)=>({
    level:i+1, upgradeCostCoins:level.cost, fireRateMultiplier:level.fireRateMultiplier, headHeightMeters:level.headHeight,
    shotIntervalSeconds:round(turret.shotIntervalSeconds/level.fireRateMultiplier),
    projectile:projectile(level.createProjectile(Vector3.Forward()).config)
  }));
  return {
    schemaVersion:2,
    simulation:{...simulationConfig,voxelPhysics,projectileDebrisResponse},
    interaction:{targets:interactionConfig,boxDrop:boxDropConfig,hammerAim},
    rooms:await roomParams(pick,sockets,shipModules),
    moduleRecovery:pick(recoveryConfig,'variants','minZombies','maxZombies','piles','piecesPerPile','cleanupPercent'),
    galaxy:{...pick(galaxy,'minPlanets','maxPlanets','guaranteedModuleSystems','moduleChancePerSystem',
      'hubShortcutChance','gateViaMiddleChance','secondBranchLinkChance','exitBonuses'), roomKinds},
    campaignStart:{
      turretPads:campaignStart.turretPads,
      coins:campaignStart.coins, turrets:campaignStart.turretPads.length, turretLevel:reactorDefaults.turretLevel,
      ammoPerTurret:reactorDefaults.fullyLoaded ? turret.maxAmmo : turret.startingAmmo
    },
    player:{...pick(player,'maxHealth','bodyHeight','bodyRadius','eyeHeight','gravity','pushStrength','blockerGapMeters'), runSpeedMps:player.runSpeed,
      accelerationMps2:player.runAcceleration, decelerationMps2:player.runDeceleration},
    core:{maxHealth:coreConfig.maxHealth},
    vacuum:pick(vacuum,'suctionOriginMeters','suctionRange','suctionHalfAngleRadians','pullSpeed',
      'collectionIntervalSeconds','maxConcurrentPulls','embeddedDebrisTolerance','gaugeRangeFragments'),
    cleanup:{airlock:pick(airlock,'launchDelaySeconds','outerDoorSeconds','ejectSeconds','buttonInteractionRange','loadInteractionRange'),
      door:pick(airlockDoorConfig,'slideDurationSeconds','interactionRange','liftClearFraction'),
      debris},
    blaster:{...pick(blaster,'shotIntervalSeconds','autoFireProbeIntervalSeconds'), projectile:projectile(cubeProjectileConfig)},
    hammer:pick(hammer,'damage','meleeRange','strikeIntervalSeconds','knockbackSpeed','impactRadius',
      'penetration','turretFireRateMultiplier','turretBoostDurationSeconds'),
    turret:{
      interactionRangeMeters:interactionConfig.turret.range,
      ...pick(turret,'autoFire','footprint','sightChecksPerFrame','maxHealth','maxAmmo','assemblyDurationSeconds','range','targetRefreshSeconds',
        'turnRadiansPerSecond','fireToleranceRadians','shotIntervalSeconds'),
      ammoWhenInstalled:turret.maxAmmo, ammoAfterRebuild:0, levels
    },
    building:buildingConfig,
    ammoCrate:{...crate, feedRadiusMeters:crate.feedRadius},
    enemies, eliteEnemies,
    elite:pick(eliteConfig,'scale','healthMultiplier','damageMultiplier','speedMultiplier','shatterWhenFrozen'),
    deliveries:{...pick(questConfig,'signalChance','hops','variants','playerShareRedirected'),
      parcel:pick(parcelConfig,'size','pickupRange','pickupRadius'),
      passenger:pick(passengerConfig,'width','height','speed','idleSeconds'),
      dock:pick(dockConfig,'interactionRange','doorSeconds','departureSeconds')},
    targeting:{...pick(targetingConfig,'playerChance','turretChance','withMechanisms','aggroReleaseRange'),
      knockbackDampingPerSecond:approachConfig.knockbackDampingPerSecond},
    defenses:{
      door:{
        maxHealth:null, model:'voxel', widthMeters:doorWidth, heightMeters:door.panelHeight,
        voxelSizeMeters:door.voxelSize, layers:door.voxelLayers, initialVoxels:benchmark.initialVoxels,
        ...pick(door,'interactionRange','maxDestroyedFractionToOpen','slideDurationSeconds','slideDistance','autoCloseSeconds','repairRangeMeters')
      },
      barricade:{maxHealth:ammoStorage.bench.health,widthMeters:2*barricadeConfig.halfWidth,
        depthMeters:round(barricadeConfig.maxZ-barricadeConfig.minZ),heightMeters:barricadeConfig.height},
      conveyor:{maxHealth:ammoStorage.conveyor.health}, generator:{maxHealth:cryoStorage.generator.health},
      pumpkinBed:{maxHealth:greenhouse.planter.health}
    },
    pricesCoins:{
      turret:buildingConfig.price, ammoCrate:crate.price, directRefillWithoutDepot:money.turretRefillCost,
      doorRepair:0, turretRepair:0, turretRebuild:0, barricade:ammoStorage.bench.price,
      conveyorRepair:ammoStorage.conveyor.repairPrice, generatorRepair:cryoStorage.generator.repairPrice,
      pumpkinReplant:greenhouse.planter.repairPrice, clawAttempt:arcade.claw.price,
      drinks:{ammo:ammoStorage.soda.price, heroDamage:greenhouse.soda.price,
        maxHealth:canteen.cola.price, speed:cryoStorage.frostCola.price}
    },
    income:{
      pickup:pick(coinConfig,'pickupRadius','pickupHeight','magnetRadius','magnetSpeed'),
      ...pick(money,'coinsPerZombie','regularDropPercent','eliteDropPercent','fallbackDropPercent','experiencePerEnemy'),
      burgerSale:pick(canteen.kiosk,'coinsPerLayer','penaltyCoins')
    },
    planetRewardModel:{
      ...pick(money,'minimumPlanetReward','paidAmmoPercent'), introTargets, profitTargets
    },
    waveRules:{
      enemyKinds, spawn:waves.spawnConfig, corridorLengthMeters:cellSpacing-2*halfRoom,
      ship:pick(ship,'approachSeconds','sealSeconds','departureSeconds','cabinDepthMeters'),
      ...pick(contracts,'firstCountdownSeconds','nextCountdownSeconds','cleanupPercent','freeEscapes'),
      ...pick(waves,'maxAliveEnemiesOnMap','maxEnemiesBeforeBreach','maxEnemiesInBoardingPassage',
        'maxWaitingBeforeNextPack','boardingSpawnIntervalSeconds','waveRecoveryHp'),
      systemExitRecoveryFraction:galaxy.recoveryFraction,
      difficultyByRooms:galaxy.difficultyByRooms,riskChance:galaxy.riskChance
    },
    benchmark:{door:pick(benchmark,'startMeters','ticksPerSecond','timeoutSeconds','solo'),barricadeHits,
      economy:{seed,stock:0,reward:0,byScenario}},
    armyPatterns:patterns,
    legacyAttacks:legacyAttacks.filter(old=>!attacks.some(a=>a.scenario===old.scenario)).map(exportAttack),
    attacks:attacks.map(exportAttack)
  };

  function exportAttack({danger,type,scenario}) {
    return {
      danger,type,scenario,estimatedRepairCoins:scenarios[scenario].repairCoins,
      ...(scenarios[scenario].patterns ? {patterns:scenarios[scenario].patterns} : {}),
      waves:scenarios[scenario].waves.map(packs=>packs.map(({roster,bossKind,intervalSeconds,pauseAfterSeconds},j)=>({
        ...Object.fromEntries(enemyKinds.filter(kind=>roster[kind]).map(kind=>[kind,roster[kind]])),
        ...(roster.bosses && {bosses:roster.bosses, ...(bossKind && {bossKind})}),
        ...(intervalSeconds!==waves.boardingSpawnIntervalSeconds && {intervalSeconds}),
        ...(j+1<packs.length && {pauseAfterSeconds})
      })))
    };
  }
}

// Compare the compact packs with the actual campaign after the game shuffles each pack.
async function checkRosters(data) {
  const { contractWaves } = await load('systems/contracts/ContractWaves');
  for (const attack of [...data.attacks,...data.legacyAttacks]) {
    const compiled = contractWaves(attack.scenario,42);
    assert.equal(attack.waves.length,compiled.length);
    attack.waves.forEach((packs,i)=>{
      const {landings,enemyPattern,eliteIndices} = compiled[i];
      assert.equal(packs.length,landings.length);
      packs.forEach((pack,j)=>{
        const {start,end,intervalSeconds,pauseAfterSeconds} = landings[j];
        const members = enemyPattern.slice(start,end);
        for (const kind of Object.keys(data.enemies)) {
          assert.equal(pack[kind] ?? 0,members.filter(k=>k===kind).length);
        }
        const bosses = eliteIndices.filter(n=>n>=start && n<end);
        assert.equal(pack.bosses ?? 0,bosses.length);
        if (pack.bossKind) assert.ok(bosses.every(n=>enemyPattern[n]===pack.bossKind));
        assert.equal(pack.intervalSeconds ?? data.waveRules.boardingSpawnIntervalSeconds,intervalSeconds);
        if (j+1<packs.length) assert.equal(pack.pauseAfterSeconds,pauseAfterSeconds);
      });
    });
  }
}

try {
  const data = await snapshot();
  await checkRosters(data);
  const file = new URL('../PARAMS.json',import.meta.url);
  const json = JSON.stringify(data,(key,value)=>{
    if(typeof value==='number') assert.ok(Number.isFinite(value),'Non-finite parameter '+key);
    return value;
  },2)+'\n';
  assert.deepEqual(JSON.parse(json),data,'Non-serializable parameter');
  if (process.argv.includes('--check')) {
    assert.deepEqual(JSON.parse(await readFile(file,'utf8')),data,'Refresh PARAMS.json with npm run export:params');
    console.log('PARAMS.json matches gameplay configs and the door benchmark.');
  } else {
    await writeFile(file,json);
    console.log('Wrote PARAMS.json');
  }
} finally {
  await server.close();
}
