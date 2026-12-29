import { readFile } from 'node:fs/promises';
import { HavokPlugin, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import HavokPhysics from '@babylonjs/havok';

// One closed campaign door, one attacker, no player or tower interference.
// Measure until the game reports a traversable gap, not until both leaves disappear.
export async function doorBenchmark(load, variants) {
  const { WorkshopDoors } = await load('scenes/workshop/map/WorkshopDoors');
  const { PassageDoorSkin } = await load('entities/doors/PassageDoorSkin');
  const { WorldDamageTargets } = await load('systems/destruction/WorldDamageTargets');
  const { VoxelDebrisController } = await load('systems/destruction/VoxelDebrisController');
  const { NavigationGrid } = await load('systems/navigation/NavigationGrid');
  const { CrowdIndex } = await load('systems/navigation/CrowdIndex');
  const { navigationConfig } = await load('systems/navigation/config');
  const { EnemyController } = await load('entities/enemies/services/EnemyController');
  const { ZombieWallAttack } = await load('entities/enemies/Zombie/services/ZombieWallAttack');
  const { RangedZombieAttack } = await load('entities/enemies/services/RangedZombieAttack');
  const { EnemyShots } = await load('systems/projectiles/EnemyShots');
  const { doorWidth } = await load('levels/layout/workshopLayout');
  const { simulationConfig } = await load('scenes/workshop/config');
  const wasm = new URL('./HavokPhysics.wasm', import.meta.resolve('@babylonjs/havok'));
  const havok = await HavokPhysics({ wasmBinary: await readFile(wasm) });
  const engine = new NullEngine();
  const dt = 1 / 60, startMeters = 3, timeoutSeconds = 120;
  const base = variants.Zombie.normal;
  const radius = Math.hypot(base.width, base.depth) * base.cell / 2 + navigationConfig.gridMarginMeters;
  const tunnel = { id:'test', tunnel:true, contains:p=>Math.abs(p.x)<=doorWidth/2 && Math.abs(p.z)<=6 };
  const goal = { feet:new Vector3(0,0,-5), isAlive:true, visibilityRadius:.3, takeDamage(){} };
  const scene = new Scene(engine);
  const random = Math.random;
  try {
    scene.enablePhysics(new Vector3(0,-simulationConfig.physicsGravityMps2,0), new HavokPlugin(true,havok));
    const skin = new PassageDoorSkin(scene);
    const result = { startMeters, ticksPerSecond:1/dt, timeoutSeconds, solo:{} };
    for (const [kind, types] of Object.entries(variants)) {
      result.solo[kind] = {};
      for (const [tier, cfg] of Object.entries(types)) {
        let seed = 427;
        Math.random = () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
        const grid = new NavigationGrid(radius,base.height*base.cell);
        grid.add({floor:true,min:new Vector3(-doorWidth/2,-.2,-6),max:new Vector3(doorWidth/2,0,6)});
        const doors = new WorkshopDoors(scene,new VoxelDebrisController(0,0,0),grid,new WorldDamageTargets());
        doors.add(Vector3.Zero(),0,skin);
        doors.finishNavigation();
        const door = doors.items[0];
        const cells = () => door.targets.reduce((n,t)=>n+t.model.remainingCells,0);
        const initial = cells();
        result.initialVoxels = initial;
        const actor = new EnemyController(new Vector3(0,0,startMeters),grid,cfg,new CrowdIndex());
        const shots = new EnemyShots(scene);
        const melee = new ZombieWallAttack(grid,doors,cfg);
        const ranged = cfg.shot && new RangedZombieAttack({grid,obstacleBreaker:doors},shots,cfg);
        let hits = 0, tick = 0, firstHit, remaining = initial;
        while (!door.passage.passable && tick*dt < timeoutSeconds) {
          ++tick;
          if (ranged) {
            const origin = ranged.origin.copyFrom(actor.position);
            if (cfg.release) {
              const {side,height,forward} = cfg.release;
              const scale = cfg.cell/types.normal.cell;
              const s = Math.sin(actor.yaw), c = Math.cos(actor.yaw);
              origin.addInPlaceFromFloats((side*c+forward*s)*scale,height*scale,(forward*c-side*s)*scale);
            } else {
              // Neutral flight height, without the visual clip's bobbing.
              origin.y += cfg.hoverHeight+cfg.shotOriginHeightCells*cfg.cell;
            }
            const target = actor.state==='recovery' ? undefined :
              ranged.choose(actor.position,goal.feet,undefined,actor.breachCell);
            actor.update(dt,target,goal,undefined,goal.feet,tunnel,1,ranged);
            shots.update(dt);
          } else {
            actor.update(dt,goal,goal,undefined,goal.feet,tunnel);
            melee.update(dt,actor);
          }
          const next = cells();
          if (next < remaining) {
            ++hits;
            firstHit ??= tick;
            remaining = next;
          }
        }
        result.solo[kind][tier] = door.passage.passable ? {
          damagingHits:hits, secondsFromStart:+(tick*dt).toFixed(3),
          secondsFromFirstHit:+((tick-firstHit)*dt).toFixed(3), removedVoxels:initial-remaining
        } : null;
        shots.dispose();
        doors.dispose();
      }
    }
    return result;
  } finally {
    Math.random = random;
    scene.dispose();
    engine.dispose();
  }
}
