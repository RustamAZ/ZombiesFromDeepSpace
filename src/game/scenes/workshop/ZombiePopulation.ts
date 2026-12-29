import { observe } from '../../shared/combatProbe';
import { spawnConfig } from '../../systems/waves/config';
import { barrelQuestConfig } from '../../systems/quests/config';
import { Scene, Vector3 } from '@babylonjs/core';
import { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import { PathBuildQueue } from '../../systems/navigation/PathBuildQueue';
import { CrowdIndex } from '../../systems/navigation/CrowdIndex';
import { ChefZombie } from '../../entities/enemies/ChefZombie/ChefZombie';
import { chefConfig } from '../../entities/enemies/ChefZombie/config';
import { TankZombie } from '../../entities/enemies/TankZombie/TankZombie';
import { tankConfig } from '../../entities/enemies/TankZombie/config';
import { Zombie } from '../../entities/enemies/Zombie/Zombie';
import { ZombieAnimationVisibility } from '../../entities/enemies/view/ZombieAnimationVisibility';
import { zombieConfig } from '../../entities/enemies/Zombie/config';
import type { ImportedZombieAsset } from '../../entities/enemies/Zombie/view/ImportedZombieAsset';
import type { ZombieVisualMode } from '../../entities/enemies/view/ZombieVisualMode';
import { ZombieSpawnModels } from '../../entities/enemies/Zombie/view/ZombieSpawnModels';
import type { Enemy, EnemyKind, EnemyTarget, MechanismsIn } from '../../entities/enemies/Enemy';
import { CleanupButton } from '../../entities/cleanup/CleanupButton';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import { RoomPassages } from '../../levels/layout/RoomPassages';
import { WorldDamageTargets } from '../../systems/destruction/WorldDamageTargets';
import { TurretDeployment } from './TurretDeployment';
import type { ZombieActor, ZombieWorld, ZombieObstacleBreaker } from '../../entities/enemies/ZombieActor';
import { EnemyShots } from '../../systems/projectiles/EnemyShots';
import { eliteVariant } from '../../entities/enemies/config';
import { boardingClearance } from '../../systems/waves/boardingClearance';
import type { SlidingDoor } from '../../entities/doors/SlidingDoor';
import { FlyZombie } from '../../entities/enemies/FlyZombie/FlyZombie';
import { flyZombieConfig } from '../../entities/enemies/FlyZombie/config';
import { FlyZombieSpawnModels, type FlyZombieAsset } from '../../entities/enemies/FlyZombie/view/FlyZombieVisual';
import type { FrameMetrics } from '../../systems/diagnostics/FrameMetrics';
import type { RoomVisibility } from '../../systems/rooms/RoomVisibility';

export interface ZombieAppearance {
  asset?: ImportedZombieAsset;
  flyAsset?: FlyZombieAsset;
  chefAsset?: ImportedZombieAsset;
  tankAsset?: ImportedZombieAsset;
  mode: ZombieVisualMode;
  destructionEnabled: boolean;
}

export class ZombiePopulation {
  readonly mannequins: Zombie[] = [];
  voices: Partial<Record<EnemyKind, (position:Readonly<Vector3>) => void>> = {};
  private readonly world: ZombieWorld;
  set onDamage(callback:ZombieWorld['onDamage']){this.world.onDamage=callback;}
  private readonly spawnRooms: readonly string[];
  private spawnCursor = 0;
  private zombieVisualMode: ZombieVisualMode;
  private zombieDestructionEnabled: boolean;
  private readonly animationVisibility = new ZombieAnimationVisibility();
  private readonly pathBuilds?: PathBuildQueue;
  private readonly prepared: (ZombieSpawnModels | FlyZombieSpawnModels)[] = [];
  private readonly shots: EnemyShots;
  private readonly spacing: number;

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly grid: NavigationGrid, private readonly debris: VoxelDebrisController,
    obstacleBreaker: ZombieObstacleBreaker, private readonly damage: WorldDamageTargets,
    private readonly coreTarget: EnemyTarget, readonly enemies: ZombieActor[], private readonly defenses: TurretDeployment,
    private readonly cleanupButtons: readonly CleanupButton[], private readonly reward: (position: Vector3,elite:boolean) => void,
    private readonly appearance: ZombieAppearance, private readonly profiler?: FrameMetrics,
    mechanisms?:MechanismsIn,private readonly visibility?:RoomVisibility,delivery?:readonly EnemyTarget[]) {
    this.zombieVisualMode = appearance.mode;
    this.zombieDestructionEnabled = appearance.destructionEnabled;
    const { level } = layout;
    const { rooms } = level;
    this.shots=new EnemyShots(scene);
    this.spacing=Math.max(zombieConfig.personalSpaceRadius,flyZombieConfig.personalSpaceRadius)*2+spawnConfig.spacingMarginMeters;
    if (level.maxPathBuildsPerFrame !== undefined)
      this.pathBuilds = new PathBuildQueue(level.maxPathBuildsPerFrame);
    this.world = {
      grid, debris, obstacleBreaker, core: coreTarget, crowd: new CrowdIndex(),
      passages: new RoomPassages(layout, 'core', grid.radius),
      mechanisms, delivery, turretsIn: id => this.defenses.inRoom(id),
      pathBuilds: this.pathBuilds, profiler
    };
    this.spawnRooms = (level.spawnRoomIds ?? (layout.boarding ? [] : ['spawn'])).map(id => {
      if (!rooms[id]) throw new Error(`Unknown spawn room: ${id}`);
      return id;
    });
    for (const position of level.zombieMannequins ?? []) this.create(new Vector3(...position), true);
  }

  setZombieVisualMode(mode: ZombieVisualMode): void {
    this.zombieVisualMode = mode;
    for (const enemy of [...this.enemies, ...this.mannequins])
      if (!enemy.deathComplete) enemy.setVisualMode(mode);
  }

  setZombieDestructionEnabled(enabled: boolean): void {
    this.zombieDestructionEnabled = enabled;
    for (const enemy of [...this.enemies, ...this.mannequins])
      if (!enemy.deathComplete) enemy.setDestructionEnabled(enabled);
  }

  refreshPassages(){
    this.world.passages=new RoomPassages(this.layout,'core',this.grid.radius);
  }

  private prepare(kind = this.layout.level.waveEnemy, elite=false) {
    if (kind === 'FlyZombie') {
      if (!this.appearance.flyAsset) throw new Error('Missing FlyZombie asset');
      return new FlyZombieSpawnModels(this.scene,this.debris,this.appearance.flyAsset,
        elite ? eliteVariant(flyZombieConfig) : flyZombieConfig);
    }
    const [config,asset] = kind==='ChefZombie' ? [chefConfig,this.appearance.chefAsset]
      : kind==='TankZombie' ? [tankConfig,this.appearance.tankAsset]
      : [zombieConfig,this.appearance.asset];
    return new ZombieSpawnModels(this.scene,elite ? eliteVariant(config) : config,this.debris,asset,kind);
  }

  prepareSpawnModels(count: number, kindAt?: (offset: number) => EnemyKind | undefined,
    eliteAt?: (offset:number)=>boolean): void {
    if (count <= 0) return;
    let next = this.prepared.at(-1);
    if (!next || next.ready) {
      if (this.prepared.length >= count) return;
      next = this.prepare(kindAt?.(this.prepared.length),eliteAt?.(this.prepared.length));
      this.prepared.push(next);
    }
    const started = this.profiler?.stamp() ?? 0;
    next.prepareNext();
    if (this.profiler) this.profiler.addZombie('prepare', this.profiler.stamp() - started);
  }

  spawnResident(position:Vector3,hp?:number){
    const enemy=this.create(position,false,this.prepare('Zombie'));
    if(hp!==undefined)enemy.restoreHp(hp);
    return enemy;
  }

  spawnAmbusher(origin:Vector3,player:Vector3){
    // A player or a turret may now occupy the original cargo position.
    const available=(point:Vector3)=>Vector3.DistanceSquared(point,player)>=barrelQuestConfig.playerClearanceMeters**2 &&
      this.grid.passable(point,point) &&
      this.defenses.turrets.every(t=>Vector3.DistanceSquared(t.position,point)>=spawnConfig.room.turretClearanceMeters**2) &&
      this.enemies.every(e=>e.state==='dead' || Vector3.DistanceSquared(e.position,point)>=this.spacing**2);
    // Cargo may have been dropped on a prop outside the navigation grid.
    // In that case use a free spot on the reactor deck near the player.
    for(const center of [origin,player])for(const radius of barrelQuestConfig.spawnRadiiMeters){
      for(let i=0;i<(radius ? 12 : 1);i++){
        const angle=i*Math.PI/6;
        const point=center.add(new Vector3(radius*Math.sin(angle),0,radius*Math.cos(angle)));
        if(center===player){
          if(!this.layout.contains('core',point,this.grid.radius))continue;
          point.y=this.layout.level.rooms.core.height ?? 0;
        }
        if(!available(point))continue;
        const actor=this.spawnResident(point);
        if(actor instanceof Zombie)return actor;
      }
    }
  }

  spawn(kind?: EnemyKind, elite=false, door?:SlidingDoor, nextPack=false): Enemy | undefined {
    const started = this.profiler?.stamp() ?? 0;
    const port=this.layout.boarding;
    if(port && door && !boardingClearance(port,door.position,door.passage.passable,this.enemies,nextPack))return;
    const position = this.zombieSpawnPosition();
    if (!position) {
      observe?.({kind:'blocked',reason:'noSpace'});
      return undefined;
    }
    const zombie = this.create(position, false, this.prepared.shift() ?? this.prepare(kind,elite));
    if (this.profiler) this.profiler.addZombie('spawn', this.profiler.stamp() - started);
    return zombie;
  }

  private boardingSpawnPosition(): Vector3 | undefined {
    const port = this.layout.boarding!;
    const spacing = this.spacing;
    const {columns,rows,columnStepMeters,firstRowMeters}=spawnConfig.boarding;
    const count=columns*rows;
    for (let i=0;i<count;i++) {
      const spot = (this.spawnCursor+i)%count;
      const x=(spot%columns-(columns-1)/2)*columnStepMeters;
      const p = port.point(x,port.length+firstRowMeters+Math.floor(spot/columns)*spacing);
      if (this.grid.passable(p,p) && this.enemies.every(e =>
        e.state==='dead' || Vector3.DistanceSquared(e.position,p)>=spacing*spacing)) {
        this.spawnCursor=(spot+1)%count;
        return p;
      }
    }
  }

  private create(position:Vector3, stationary:boolean, prepared?:ZombieSpawnModels|FlyZombieSpawnModels):ZombieActor {
    const models=stationary ? undefined : prepared ?? this.prepare();
    const kind = models instanceof FlyZombieSpawnModels ? 'FlyZombie' : models?.kind;
    let zombie:ZombieActor;
    const options={visualMode:this.zombieVisualMode, destructionEnabled:this.zombieDestructionEnabled,
      onVoice: kind && !models?.config.elite ? this.voices[kind] : undefined,
      onDefeated:stationary ? ()=>{} : (point:Vector3)=>this.reward(point,!!models?.config.elite)};
    if(models instanceof FlyZombieSpawnModels)zombie=new FlyZombie(this.scene,position,this.world,options,models,this.shots);
    else {
      const walker={...options,asset:models ? models.asset : this.appearance.asset,stationary};
      if(models?.kind==='ChefZombie')zombie=new ChefZombie(this.scene,position,this.world,walker,models,this.shots);
      else if(models?.kind==='TankZombie')zombie=new TankZombie(this.scene,position,this.world,walker,models);
      else zombie=new Zombie(this.scene,position,this.world,walker,models?.config ?? zombieConfig,models);
    }
    if(stationary && zombie instanceof Zombie)this.mannequins.push(zombie);
    else this.enemies.push(zombie);
    this.damage.registerActor(zombie, zombie.getDamageMeshes());
    this.visibility?.track(zombie.getDamageMeshes(),zombie.position,zombie.visualHeight);
    return zombie;
  }

  private zombieSpawnPosition(): Vector3 | undefined {
    if (this.layout.boarding) return this.boardingSpawnPosition();
    const room = this.spawnRooms[this.spawnCursor];
    this.spawnCursor = (this.spawnCursor + 1) % this.spawnRooms.length;
    const {x: centerX, z: centerZ} = this.layout.center(room);
    const inset = this.grid.radius + spawnConfig.room.wallInsetMeters, extent = this.layout.radius(room) - inset;
    const minDistance = this.spacing ** 2;
    const available = (position: Vector3): boolean =>
      this.layout.contains(room, position, inset) &&
      this.grid.passable(position, position) &&
      this.defenses.turrets.every(turret => Vector3.DistanceSquared(position, turret.position) > spawnConfig.room.turretClearanceMeters ** 2) &&
      this.enemies.every(enemy => enemy.state === 'dead' ||
        Vector3.DistanceSquared(position, enemy.position) >= minDistance) &&
      this.cleanupButtons.every(button => Vector3.DistanceSquared(position, button.position) > minDistance);
    for (let attempt = 0; attempt < spawnConfig.room.randomAttempts; ++attempt) {
      const position = new Vector3(centerX + (Math.random() * 2 - 1) * extent, 0, centerZ + (Math.random() * 2 - 1) * extent);
      if (available(position)) return position;
    }
    for (let x = -Math.floor(extent); x <= extent; ++x)
      for (let z = -Math.floor(extent); z <= extent; ++z) {
        const position = new Vector3(centerX + x, 0, centerZ + z);
        if (available(position)) return position;
      }
    return new Vector3(centerX, 0, centerZ);
  }
  update(dt: number, player: EnemyTarget, timeSeconds: number): void {
    this.updateEnemyActors(dt, player, timeSeconds);
    this.shots.update(dt);
    this.updateMannequins(dt);
  }

  private updateEnemyActors(dt: number, player: EnemyTarget, timeSeconds: number): void {
    this.pathBuilds?.beginFrame();
    let started = this.profiler?.stamp() ?? 0;
    this.animationVisibility.update(this.scene, this.enemies, timeSeconds,this.visibility);
    if (this.profiler) {
      const elapsed = this.profiler.stamp() - started;
      this.profiler.add('zombieLogic', elapsed);
      this.profiler.addZombie('visibility', elapsed);
    }
    const playerRoom = this.world.passages.at(player.feet) ?? null;
    for (const enemy of this.enemies) {
      if (enemy.deathComplete) continue;
      const animate = this.animationVisibility.shouldAnimate(enemy);
      this.profiler?.noteZombieUpdate(animate);
      const visualBefore = this.profiler?.value('zombieVisual') ?? 0;
      started = this.profiler?.stamp() ?? 0;
      observe?.({kind:'acting',enemy});
      enemy.update(dt, player, animate, playerRoom);
      observe?.({kind:'acted',enemy});
      if (this.profiler) this.profiler.add('zombieLogic',
        this.profiler.stamp() - started - (this.profiler.value('zombieVisual') - visualBefore));
    }
  }

  private updateMannequins(dt: number): void {
    for (const mannequin of this.mannequins) if (!mannequin.deathComplete) {
      this.profiler?.noteZombieUpdate(true);
      const visualBefore = this.profiler?.value('zombieVisual') ?? 0;
      const started = this.profiler?.stamp() ?? 0;
      mannequin.update(dt, this.coreTarget, true);
      if (this.profiler) this.profiler.add('zombieLogic',
        this.profiler.stamp() - started - (this.profiler.value('zombieVisual') - visualBefore));
    }
  }

  clearAttackers(): void {
    this.shots.clearActive();
    for(const enemy of this.enemies){
      if(enemy.state!=='dead')enemy.takeDamage(enemy.config.maxHealth);
    }
  }

  dispose(): void {
    this.shots.dispose();
    for (const models of this.prepared) models.dispose();
    this.prepared.length = 0;
    for (const group of [this.enemies, this.mannequins]) {
      for (const actor of group) {
        this.damage.removeActor(actor, actor.getDamageMeshes());
        actor.dispose();
      }
      group.length = 0;
    }
  }

  removeFinished(): void {
    for (const group of [this.enemies, this.mannequins]) {
      for (let index = group.length - 1; index >= 0; index--) {
        const actor = group[index];
        if (!actor.deathComplete || this.debris.hasOwner(actor.target.model)) continue;
        this.damage.removeActor(actor, actor.getDamageMeshes());
        group.splice(index, 1);
        actor.dispose();
      }
    }
  }
}
