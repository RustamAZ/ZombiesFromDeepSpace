import assert from 'node:assert/strict';
import { MeshBuilder, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { createServer } from 'vite';

const server = await createServer({configFile:false, logLevel:'error', appType:'custom',
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true, watch:null, ws:false}});
const engine = new NullEngine();
try {
  const load = path => server.ssrLoadModule('/src/game/'+path+'.ts');
  const {EnemyShots} = await load('systems/projectiles/EnemyShots');
  const {flyZombieConfig:cfg} = await load('entities/enemies/FlyZombie/config');
  const {thirdLevel,stressTest} = await load('levels/thirdLevel/config');
  assert.equal(thirdLevel.waveEnemy,'FlyZombie');
  assert.equal(stressTest.waveEnemy,'Zombie');
  assert.deepEqual(thirdLevel.waves.map(w=>w.enemyCount), [15, 10, 10, 10, 10, 10, 10]);

  const scene = new Scene(engine);
  const shots = new EnemyShots(scene);
  let damage = 0;
  const target = {eyes:new Vector3(0,1,5), visibilityRadius:.4, isAlive:true, takeDamage:n=>damage+=n};
  const origin = new Vector3(0,1,0);
  const launch = () => shots.launch(origin,target,cfg.damage,cfg.shot);
  const finish = () => shots.update(cfg.shot.range / cfg.shot.speed + .01);
  launch();
  shots.update(.1);
  assert.equal(damage,0);
  target.eyes.x = 2;
  finish();
  assert.equal(damage,0,'A moving target can dodge');
  target.eyes.x = 0;
  launch();
  finish();
  assert.equal(damage,cfg.damage,'A long frame still detects contact');

  const wall = MeshBuilder.CreateBox('cover',{size:2},scene);
  wall.checkCollisions = true;
  wall.position.set(0,1,2.5);
  wall.computeWorldMatrix(true);
  assert.equal(shots.clear(origin,target),false);
  launch();
  finish();
  assert.equal(damage,cfg.damage,'Cover intercepts a shot');
  wall.position.z = 5;
  wall.computeWorldMatrix(true);
  target.shotCollider = wall;
  assert.ok(shots.clear(origin,target));
  launch();
  finish();
  assert.equal(damage,2*cfg.damage,'A mechanism cannot block shots aimed at itself');
  launch();
  shots.dispose();
  assert.equal(scene.getMeshByName('enemy-shot'),null);
  console.log('FlyZombie waves, travel, dodging, cover, mechanism hits and disposal passed.');
} finally {
  engine.dispose();
  await server.close();
}
