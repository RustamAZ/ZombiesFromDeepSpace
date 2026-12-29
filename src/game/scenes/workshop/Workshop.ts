import { observe } from '../../shared/combatProbe';
import { navigationConfig } from '../../systems/navigation/config';
import { tutorialRules } from '../../levels/tutorial/rules';
import type { ShipState } from '../../data/profile/RunCheckpoint';
import { restoreDebris } from './RestoreDebris';
import { WaveCleanup } from '../../systems/cleanup/WaveCleanup';
import { TutorialScenario } from '../../levels/tutorial/TutorialScenario';
import { NavigationComputer } from '../../entities/navigationComputer/NavigationComputer';
import { NavigationComputerVisual } from '../../entities/navigationComputer/NavigationComputerVisual';
import { navigationComputerConfig } from '../../entities/navigationComputer/config';
import { registerMapSolid } from './map/registerMapSolid';
import { InfoTerminals } from '../../entities/infoTerminal/InfoTerminals';
import { shipModules } from '../../levels/campaign/config';
import type { RecoveryState } from '../../systems/moduleRecovery/ModuleRecovery';
import { RecoveryWorld } from './RecoveryWorld';
import type { ZombieActor } from '../../entities/enemies/ZombieActor';
import { SceneStatistics } from '../../systems/diagnostics/SceneStatistics';
import { type AbstractMesh, MeshBuilder, Ray, Scene, type TransformNode, Vector3 } from '@babylonjs/core';
import { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import { shooterDebrisConfig } from '../../systems/destruction/destructionConfig';
import { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import { zombieConfig } from '../../entities/enemies/Zombie/config';
import type { EnemyTarget } from '../../entities/enemies/Enemy';
import { halfRoom } from '../../levels/layout/workshopLayout';
import type { ProjectileSystem } from '../../systems/projectiles/ProjectileSystem';
import type { Turret } from '../../entities/turrets/Turret';
import type { WorkshopAssets } from './WorkshopAssets';
import { Core } from '../../entities/core/Core';
import { CoreVisual } from '../../entities/core/CoreVisual';
import { EnemyWaveController } from '../../systems/waves/EnemyWaveController';
import { waveRecoveryHp } from '../../systems/waves/config';
import type { PlayerCharacter } from '../../entities/player/PlayerCharacter';
import type { LevelDefinition } from '../../levels/LevelDefinition';
import { LevelScenario, type ScenarioContext } from '../../levels/scenarios/LevelScenario';
import type { PlayerProfile } from '../../data/profile/PlayerProfile';
import type { RoomContext } from '../../rooms/RoomModule';
import { SlidingDoor } from '../../entities/doors/SlidingDoor';
import { RunProfile } from '../../data/profile/RunProfile';
import { CleanupButton } from '../../entities/cleanup/CleanupButton';
import type { PlaySound, SyncDockingSound } from '../../systems/audio/config';
import { DeliveryWorld } from '../../systems/quests/DeliveryWorld';
import { CarrySlot } from '../../entities/carry/CarrySlot';
import { PlacementGrid } from '../../systems/building/PlacementGrid';
import { Vacuum } from '../../entities/weapons/variants/vacuum/Vacuum';
import type { HandItem } from '../../entities/weapons/HandItem';
import { WorkshopGeometry } from './map/WorkshopGeometry';
import { WorkshopDoors } from './map/WorkshopDoors';
import { RoomLayout } from '../../levels/layout/RoomLayout';
import { coinConfig } from '../../entities/coins/config';
import { reactorBaseWidth, coreTargetConfig } from '../../entities/core/config';
import { WorldDamageTargets } from '../../systems/destruction/WorldDamageTargets';
import { WorldInteractions } from './interactions/WorldInteractions';
import type { InteractionActions } from '../../systems/interaction/InteractionActions';
import { TurretDeployment } from './TurretDeployment';
import { ZombiePopulation, type ZombieAppearance } from './ZombiePopulation';
import { HammerStrike } from '../../entities/weapons/variants/hammer/services/HammerStrike';
import { Aiming } from '../../systems/interaction/Aiming';
import { DebrisCollector } from '../../entities/weapons/variants/vacuum/services/DebrisCollector';
import type { FrameMetrics } from '../../systems/diagnostics/FrameMetrics';
import { ConstructionShop } from '../../systems/building/ConstructionShop';
import { AmmoSupply } from '../../entities/ammo/services/AmmoSupply';
import { CoinPickups } from '../../entities/coins/services/CoinPickups';
import { CoinDrops } from '../../systems/economy/CoinDrops';
import { economyConfig } from '../../systems/economy/config';
import { SceneGlow } from '../../shared/rendering/SceneGlow';
import { BoardingCycle } from '../../systems/waves/BoardingCycle';
import { BoardingShipView } from '../../entities/boardingShip/BoardingShipView';
import { BoardingLockView } from '../../entities/boardingShip/BoardingLockView';

import { ThrowSystem } from '../../systems/throwing/ThrowSystem';
import { RoomManager } from '../../systems/rooms/RoomManager';
import { findRecoveryPoint } from '../../systems/rooms/findRecoveryPoint';
import { PlayerBlockers } from '../../systems/movement/PlayerBlockers';
import { RoomVisibility } from '../../systems/rooms/RoomVisibility';
import { BuffSystem } from '../../systems/buffs/BuffSystem';

import { DockingShake } from './DockingShake';

export class Workshop {
  readonly dockingShake = new DockingShake();
  readonly rooms:RoomManager;
  private readonly visibility?:RoomVisibility;
  private readonly throws:ThrowSystem;
  readonly buffs=new BuffSystem();
  readonly carry: CarrySlot;
  readonly delivery?:DeliveryWorld;
  readonly info?:InfoTerminals;
  recovery?:RecoveryWorld;
  readonly runProfile = new RunProfile();
  readonly core: Core;
  readonly waves: EnemyWaveController;
  readonly scenario: LevelScenario;
  get tutorial(){
    return this.scenario instanceof TutorialScenario && this.scenario.step ? this.scenario : undefined;
  }
  readonly zombies: ZombiePopulation;
  readonly statistics: SceneStatistics;
  readonly defenses: TurretDeployment;
  readonly navigation?:NavigationComputer;
  private readonly navigationVisual?:NavigationComputerVisual;
  readonly interactions: WorldInteractions;
  readonly hammer: HammerStrike;
  readonly collector: DebrisCollector;
  readonly layout: RoomLayout;
  private readonly grid: NavigationGrid;
  private readonly playerBlockers = new PlayerBlockers();
  private readonly debris = new VoxelDebrisController(
    shooterDebrisConfig.retainedChips, shooterDebrisConfig.maxActivePhysicsBodies, shooterDebrisConfig.retainedSections);
  private readonly map: WorkshopGeometry;
  readonly doors: WorkshopDoors;
  private readonly shop: ConstructionShop;
  private readonly ammo: AmmoSupply;
  private readonly coins: CoinPickups;
  readonly drops=new CoinDrops();
  private vacuum?: Vacuum;
  readonly cleanup = new WaveCleanup(()=>this.debris.cleanupCount);
  private readonly manualStart:boolean;
  private readonly boarding?: BoardingCycle;
  private readonly boardingShip?: BoardingShipView;
  private boardingLock?: BoardingLockView;

  constructor(private readonly scene: Scene, projectiles: ProjectileSystem, damage: WorldDamageTargets,
    profile: PlayerProfile, level: LevelDefinition, onCoreDestroyed: () => void,
    private readonly onSound: PlaySound, appearance: ZombieAppearance, private readonly assets: WorkshopAssets,
    heldItemAnchor: TransformNode, private readonly player:Pick<PlayerCharacter,'heal'|'healPoints'|'equipment'>,
    controls:Pick<RoomContext,'camera'|'health'|'saveProgress'|'createWorldLoop'>,
    private readonly syncDockingSound: SyncDockingSound,
    private readonly profiler?: FrameMetrics) {
    this.manualStart=!!level.campaign || level.id==='tutorial';
    this.carry = new CarrySlot(heldItemAnchor, () => onSound('heldItemPickup'));
    this.layout = new RoomLayout(level);
    const grid = new NavigationGrid(Math.hypot(zombieConfig.width, zombieConfig.depth) * zombieConfig.cell / 2 + navigationConfig.gridMarginMeters,
      zombieConfig.height * zombieConfig.cell);
    this.grid=grid;
    this.doors = new WorkshopDoors(scene, this.debris, grid, damage, point => onSound('zombieDoorHit', point));
    const mapStart=scene.meshes.length;
    this.map = new WorkshopGeometry(scene, this.layout, grid, this.doors, this.playerBlockers, assets.reactorRoom, assets.trashAirlock, assets.passage);
    if(this.layout.reactor && assets.navigation){
      const origin=this.layout.reactor.at(4,.05);
      this.navigation=new NavigationComputer(origin,level.campaign?.travel);
      this.navigationVisual=new NavigationComputerVisual(scene,assets.navigation,this.navigation);
      for(const {width,height,depth,z} of navigationComputerConfig.solids){
        const body=MeshBuilder.CreateBox('Navigation cabinet',{width,height,depth},scene);
        body.position.copyFrom(origin).addInPlaceFromFloats(0,height/2,z);
        body.isVisible=false;
        body.metadata={placementBlocker:true};
        registerMapSolid(grid,body,width,height,depth);
      }
    }
    if (level.campaign || this.layout.entries.some(([,room])=>room.module)) {
      this.visibility=new RoomVisibility(scene,this.doors.items);
      this.visibility.trackScenery(mapStart);
    }
    const port = this.layout.boarding;
    if (port) {
      if (!assets.boardingShip) throw new Error('Missing boarding ship modules');
      const window = this.layout.reactor?.at(6)
        ?? this.layout.center('core').addInPlaceFromFloats(-this.layout.radius('core'), 0, 0);
      this.boardingShip = new BoardingShipView(scene, assets.boardingShip, port, window);
      this.boardingLock = new BoardingLockView(scene,port);
      this.boarding = new BoardingCycle(this.boardingShip,this.boardingLock,()=>this.clearBoardingDeck());
      const door = this.doors.items[this.map.boardingDoorIndex!];
      door.accessLocked = door.damageLocked = true;
    }

    const aiming = new Aiming(scene);
    if(level.campaign && assets.delivery && this.layout.reactor)
      this.delivery=new DeliveryWorld(scene,this.layout,this.placedDoors,assets.delivery,grid,this.carry,aiming,this.runProfile,
        level.campaign.quests,(point,player)=>this.zombies.spawnAmbusher(point,player),
        player=>this.layout.contains('core',player,.2) && !this.waves.inCombat && !level.campaign?.recovery,
        this.playerBlockers,this.visibility);
    const placement = new PlacementGrid(level.turretLimits);
    for(const [id,room] of this.layout.entries){
      if(room.turretPads)placement.setSlots(id,room.turretPads.positions.map(p=>new Vector3(...p)));
    }
    this.runProfile.addCoins(level.startingCoins ?? 0);
    this.coins = new CoinPickups(scene, this.runProfile, point => onSound('coin',point));
    const reactor = this.layout.reactor;
    this.ammo = new AmmoSupply(scene, reactor?.center ?? (level.ammoDepotPosition && new Vector3(...level.ammoDepotPosition)),
      this.carry, aiming, this.runProfile, point => onSound('ammoCrateLand', point), assets.ammoCrate, assets.ammoShop);
    const corePosition = reactor?.center ?? this.layout.center('core').addInPlace(new Vector3(0, 0, coreTargetConfig.legacyWallOffsetMeters - halfRoom));
    const coreView=new CoreVisual(scene, corePosition, assets.reactorCore);
    this.visibility?.track(coreView.root.getChildMeshes(),corePosition,reactorBaseWidth);
    this.core = new Core(coreView, undefined, onCoreDestroyed);
    const core = this.core;
    const halfBase = reactorBaseWidth / 2;
    if (reactor) grid.add({ min: corePosition.add(new Vector3(-halfBase,0,-halfBase)),
      max: corePosition.add(new Vector3(halfBase,coreTargetConfig.blockerHeightMeters,halfBase)) });
    const activeEnemies: ZombieActor[] = [];
    this.throws=new ThrowSystem(scene,mesh=>damage.isEnemyHitMesh(mesh),point=>onSound('heldItemDrop',point));
    this.rooms=new RoomManager(this.layout,assets.roomModels,placement,{
      heldItemAnchor, heal:fraction=>player.heal(fraction), throws:this.throws, inventory:new Map(),
      ...controls,profile:level.campaign ?? profile,damage,debris:this.debris,sound:onSound,visibility:this.visibility,
      scene,grid,carry:this.carry,aiming,buffs:this.buffs,enemies:activeEnemies,
      blastDoors:(point,radius)=>this.doors.blast(point,radius),
      spend:(price,position)=>{
        const paid=this.optionalPurchaseCoins>=price && this.runProfile.spendCoins(price);
        if (paid && price>0 && !this.runProfile.unlimited) onSound('purchase',position);
        return paid;
      },
      credit:coins=>this.runProfile.addCoins(coins)
    });
    if (this.visibility)
      this.debris.groundHeight=(x,z)=>grid.groundHeight(x,z);
    this.doors.finishNavigation();
    const coreTarget: EnemyTarget = {
      get feet() { return core.position; }, get eyes() { return core.position.add(new Vector3(0, coreTargetConfig.aimHeightMeters, 0)); },
      get isAlive() { return !core.isDestroyed; },
      visibilityHeight: coreTargetConfig.visibilityHeightMeters, visibilityRadius: coreTargetConfig.visibilityRadiusMeters,
      approachPoint: reactor ? from => {
        const dx = from.x-corePosition.x, dz = from.z-corePosition.z;
        const distance = Math.max(Math.abs(dx), Math.abs(dz));
        const standOff = halfBase + grid.radius + coreTargetConfig.approachGapMeters;
        return distance ? corePosition.add(new Vector3(dx * standOff / distance, 0, dz * standOff / distance))
          : corePosition.add(new Vector3(0,0,standOff));
      } : undefined,
      takeDamage: amount => core.takeDamage(amount)
    };
    const hidden = new Set<AbstractMesh>();
    SceneGlow.forScene(scene).occludedMeshes = eye => {
      hidden.clear();
      this.map.doorOcclusion.update(eye);
      for (const enemy of activeEnemies) {
        if (enemy.deathComplete || !this.map.doorOcclusion.hides(enemy.position, eye.y, enemy.visualHeight + zombieConfig.cell)) continue;
        for (const mesh of enemy.getDamageMeshes()) hidden.add(mesh);
      }
      return hidden;
    };
    this.defenses = new TurretDeployment(scene, this.layout, projectiles, assets.turret,
      activeEnemies, muzzle => onSound('turret',muzzle), placement, profiler,this.visibility);
    this.zombies = new ZombiePopulation(scene, this.layout, grid, this.debris, this.doors, damage,
      coreTarget, activeEnemies, this.defenses, this.placedCleanupButtons, (position,elite) => {
        if(!this.drops.defeat(elite))return;
        const port=this.layout.boarding;
        const inShip = port && port.contains(position, port.length-coinConfig.boardingThresholdMeters, port.length+port.cabinDepth);
        this.coins.spawn(inShip ? port.point(port.lateral(position),port.length-coinConfig.boardingDropInsetMeters) : position);
      }, appearance, profiler,level.campaign || this.rooms.hasObjectives ? this.rooms.objectives : undefined,this.visibility,this.delivery?.targets);
    this.zombies.voices = {
      Zombie: point => onSound('zombieVoice',point),
      FlyZombie: point => onSound('flyZombieVoice',point)
    };
    const pending=level.campaign?.recovery;
    if(assets.infoTerminal){
      const start=scene.meshes.length;
      this.info=new InfoTerminals(scene,assets.infoTerminal,this.layout,aiming,pending?.kind);
      this.visibility?.trackScenery(start);
    }
    if(pending)this.startRecovery(pending);
    this.statistics = new SceneStatistics(scene, this.zombies.enemies, this.debris);
    this.scenario = level.createScenario(this.scenarioContext(profile), level.finishAfterLastWave ? level.waves.length : undefined);
    this.shop = new ConstructionShop(scene, this.layout, placement, this.carry, aiming, this.zombies.enemies,
      this.optionalPurchaseCoins, position => {
        this.defenses.install(position, this.buffs.ammoMultiplier, this.rooms.supplies(position));
        onSound('turretInstall', position);
      },
      point => onSound('turretKitLand', point), assets.turretKit, assets.turretShop);
    if (reactor && this.visibility) {
      for (const shop of [assets.ammoShop,assets.turretShop]) {
        if (shop) this.visibility.track(shop.meshes[0].getChildMeshes(),reactor.center,reactor.radius);
      }
    }
    this.waves = new EnemyWaveController(level.waves, (kind,elite,nextPack) => this.zombies.spawn(kind,elite,
      this.map.boardingDoorIndex===undefined ? undefined : this.placedDoors[this.map.boardingDoorIndex],nextPack), {
      ready: () => this.scenario.requirements.complete && (!this.manualStart || this.cleanup.ready),
      completed: wave => {
        if(level.sandbox)return;
        observe?.({kind:'beforeRecovery'});
        player.healPoints(waveRecoveryHp.player);
        this.core.healPoints(waveRecoveryHp.core);
        observe?.({kind:'afterRecovery'});
        this.buffs.completeWave();
        this.rooms.completeWave();
        if(this.tutorial){
          const door=this.placedDoors[0];
          if(!door.isDamaged){
            door.damageLocked=false;
            const {heightMeters,radiusMeters}=tutorialRules.doorDamage;
            this.doors.blast(door.position.add(new Vector3(0,heightMeters,0)),radiusMeters);
          }
          // A turret can kill every zombie beyond the still-locked door.
          const port=this.layout.boarding!;
          this.debris.discardWhere(point=>port.along(point)>0);
          this.cleanup.begin(()=>this.vacuum!.fill);
          this.tutorial.afterBattle(this.placedTurrets[0]);
          return;
        }
        if (wave === this.waves.totalWaves) return;
        if (this.manualStart) this.cleanup.begin();
        this.scenario.onWaveCompleted(wave);
      },
      started: wave => {
        // Legacy planets were priced with one coin per kill.
        this.drops.begin(level.sandbox ? economyConfig.regularDropPercent : level.campaign?.travel.current.dropPercent ?? economyConfig.fallbackDropPercent);
        this.scenario.onWaveStarted(wave);
      }
    }, () => level.campaign ? level.campaign.defeatedEnemy() : profile.addExperience(economyConfig.experiencePerEnemy), level.finishAfterLastWave,this.boarding);
    this.interactions = new WorldInteractions(scene, aiming, this.carry, this.runProfile, this.shop, this.ammo,
      this.placedTurrets, this.placedDoors, this.placedCleanupButtons, this.trashAirlock, this.debris, {
      filter:level.id==='tutorial' ? action=>this.tutorial?.filter(action) ?? action : undefined,
      isAutomaticDoor: index => this.isAutomaticDoor(index),
      canPurchase: () => this.waves.canPurchase, availableCoins: () => this.optionalPurchaseCoins,
      launched: () => {
        if(this.vacuum?.isEmpty)this.recovery?.ejected();
        if(this.tutorial?.step==='eject'){
          this.debris.clear();
          this.tutorial.ejected();
        }
        if(this.manualStart && this.waves.status.phase==='objectives' && this.scenario.canConfirmLaunch)
          this.cleanup.confirm();
      },
      needsCleaning: id => this.needsCleaning(id)
    }, onSound,this.rooms,this.navigation,this.delivery,this.info);
    this.hammer = new HammerStrike(scene, aiming, this.zombies.enemies, this.zombies.mannequins,
      this.placedTurrets, this.placedDoors, door => this.doors.repair(door), damage, () => this.canMaintain,
      (ray,reach)=>this.rooms.repair(ray,reach));
    this.collector = new DebrisCollector(scene, this.debris, () => this.canMaintain, () => onSound('vacuum'), profiler);
  }

  private clearBoardingDeck(){
    const port=this.layout.boarding!;
    this.debris.discardWhere(p=>p.y<port.origin.y-1 || (port.along(p)>=port.length-.29 && !this.layout.containingRoom(p)));
  }

  async dockModule(pending:RecoveryState){
    const {kind}=pending;
    const module=shipModules[kind];
    await this.assets.prepareRoom(this.scene,module.model);
    if(this.scene.isDisposed)return;
    if(this.recovery?.state===pending)return this.scene.whenReadyAsync();
    if(!this.boarding || !this.boardingShip || !this.assets.roomModels.has(module.model) ||
      this.rooms.get(kind) || this.layout.level.campaign?.recovery!==pending)throw new Error('Invalid docking '+kind);

    // Victory can pause the transport mid-departure. Retire only its temporary deck and barrier.
    this.clearBoardingDeck();
    this.boardingLock?.dispose();
    this.layout.append(module);
    const first=this.map.extendBoarding(kind);
    this.info?.attach(kind);
    this.visibility?.trackScenery(first);
    this.rooms.attach(kind);
    this.defenses.attach(kind);
    this.doors.finishNavigation();
    this.zombies.refreshPassages();
    const port=this.layout.boarding!;
    this.boardingShip.relocate(port);
    this.boardingLock=new BoardingLockView(this.scene,port);
    this.boarding.relocate(this.boardingLock);
    const outer=this.placedDoors[this.map.boardingDoorIndex!];
    outer.damageLocked=outer.accessLocked=true;
    this.startRecovery(pending);
    this.visibility?.update();
    await this.scene.whenReadyAsync();
  }

  private startRecovery(pending:RecoveryState){
    this.rooms.lock(pending.kind);
    this.map.updateSignals(0, false, pending.kind);
    this.drops.begin(economyConfig.regularDropPercent);
    this.recovery=new RecoveryWorld(pending,this.scene,this.layout,this.placedDoors,this.grid,this.zombies,this.debris);
  }

  finishRecovery(){
    this.recovery?.clear();
    this.recovery=undefined;
    this.rooms.lock();
    this.info?.unlock();
    this.delivery?.sync();
  }

  snapshot(hp:number):ShipState {
    this.recovery?.snapshot();
    const rooms=this.rooms.snapshot();
    return {
      hp,core:this.core.health,wallet:this.runProfile.serialize(),buffs:this.buffs.snapshot(),
      turrets:this.defenses.snapshot(rooms),
      doors:this.doors.snapshot(),rooms,coins:this.coins.snapshot(),
      kit:this.shop.snapshot(),crates:this.ammo.snapshot(),debris:this.debris.snapshot(this.recovery?.state),
      vacuum:this.vacuum?.fill ?? 0,cargo:this.trashAirlock?.storedCargo ?? 0
    };
  }
  restoreState(s:ShipState){
    this.core.takeDamage(this.core.maxHealth-s.core);
    this.buffs.restoreState(s.buffs);
    this.rooms.restoreState(s.rooms);
    this.doors.restoreState(s.doors);
    this.defenses.restoreState(s,this.buffs.ammoMultiplier,p=>this.rooms.supplies(p));
    this.coins.restoreState(s.coins);
    this.shop.restoreState(s.kit);
    this.ammo.restoreState(s.crates);
    restoreDebris(this.scene,this.debris,s.debris);
    this.vacuum?.restoreFill(s.vacuum);
    this.trashAirlock?.restoreCargo(s.cargo);
  }

  private scenarioContext(profile:PlayerProfile): ScenarioContext {
    return {
      isClean: () => this.manualStart ? this.cleanup.ready : this.trashAirlock
        ? this.debris.count === 0 && (this.vacuum?.fill ?? 0) === 0
        : this.placedCleanupButtons.every(button => this.debris.countIn(button.bounds, true) === 0),
      addCoins: amount => this.runProfile.addCoins(amount),
      recordCompletion:()=>this.layout.level.recordCompletion?.(profile)
    };
  }

  get placedTurrets(): readonly Turret[] { return this.defenses.turrets; }
  get placedDoors(): readonly SlidingDoor[] { return this.doors.items; }
  get placedCleanupButtons(): readonly CleanupButton[] { return this.map.cleanupButtons; }
  get trashAirlock() { return this.map.trashAirlock; }
  get hasTrashToEject():boolean {
    return !!this.trashAirlock && (
      (this.waves.status.phase==='objectives' && !this.cleanup.ready) ||
      this.trashAirlock.storedCargo>0 || (this.vacuum?.fill ?? 0)>0 || this.debris.hasCleanupDebris
    );
  }
  get ammoDepot() { return this.ammo.depot; }
  get optionalPurchaseCoins(): number { return Math.max(0, this.runProfile.coins - this.scenario.reservedCoins); }
  get canMaintain(): boolean {
    if(this.tutorial)return !this.tutorial.combat;
    return !!this.layout.level.campaign?.safe || this.waves.status.phase === 'objectives' || this.waves.status.phase === 'intermission';
  }

  needsCleaning(id: string): boolean {
    const button = this.placedCleanupButtons.find(item => item.roomId === id);
    return this.waves.canPurchase && !!button && this.debris.countIn(button.bounds) > 0;
  }

  registerVacuum(vacuum: Vacuum): void {
    if (this.vacuum && this.vacuum !== vacuum) throw new Error('Workshop vacuum is already registered');
    this.vacuum = vacuum;
  }

  recoveryPoint(feet:Vector3) {
    return findRecoveryPoint(this.scene,this.layout,this.grid,feet,this.zombies.enemies,this.playerBlockers);
  }

  movementBlockers(playerPosition: Vector3) {
    return this.playerBlockers.at(playerPosition);
  }

  private isAutomaticDoor(index: number): boolean {
    return !this.waves.inCombat && !this.tutorial &&
      index !== this.map.boardingDoorIndex && index !== this.recovery?.pendingEntrance;
  }

  update(dt: number, player: EnemyTarget, timeSeconds: number, hammerSelected = false): void {
    const debrisStarted = this.profiler?.stamp() ?? 0;
    this.debris.update(dt);
    if (this.profiler) this.profiler.addVacuum('debrisUpdate', this.profiler.stamp() - debrisStarted);
    this.coins.update(dt, player.feet);
    this.throws.update(dt);
    this.visibility?.update();
    this.core.visual.update(timeSeconds,this.visibility);
    this.recovery?.update(dt,player.feet);
    this.zombies.update(dt, player, timeSeconds);
    this.delivery?.update(dt,player.feet,this.waves.inCombat);
    this.zombies.prepareSpawnModels(this.waves.modelsToPrepare, this.waves.enemyKindAt, this.waves.eliteAt);
    this.boarding?.update(dt);
    const dock = this.delivery?.dock;
    this.dockingShake.update(timeSeconds, this.boarding?.dockingProgress ?? 0, dock?.dockingProgress ?? 0);
    if (this.boardingShip) this.syncDockingSound('enemyShipDocking', this.boardingShip.position, this.boarding?.secondsToDock);
    if (dock) this.syncDockingSound('shuttleDocking', dock.shuttlePosition, dock.secondsToDock);
    this.waves.update(dt);
    this.map.updateSignals(timeSeconds, this.waves.inCombat, this.recovery?.state.kind);
    if (this.boarding) {
      const door = this.placedDoors[this.map.boardingDoorIndex!], phase = this.waves.status.phase;
      const combat = this.waves.inCombat;
      door.damageLocked = !combat;
      // Permit collection/repair between waves and return from inside the collar.
      const port = this.layout.boarding!;
      const insideCollar = port.contains(player.feet,port.along(door.position)+door.config.voxelSize,port.length);
      door.accessLocked = !!this.tutorial || (!combat && phase!=='objectives' && !this.layout.level.campaign?.safe && !insideCollar && !this.layout.level.sandbox);
    }
    this.zombies.removeFinished();
    for (const button of this.placedCleanupButtons) button.setActive(this.needsCleaning(button.roomId));
    const phase=this.waves.status.phase;
    this.rooms.update(dt,this.waves.inCombat,player);
    const multiplier=this.buffs.ammoMultiplier;
    for (const turret of this.defenses.turrets)
      turret.setSupply(multiplier,!!this.layout.level.sandbox?.flags.ammo || this.rooms.supplies(turret.position));
    this.defenses.update(dt, timeSeconds);
    if(!this.tutorial || this.tutorial.step==='deliver')this.ammo.feedEmptyTurrets(this.placedTurrets,multiplier);
    const nearPlayer = (point: Vector3) => Vector3.DistanceSquared(point, player.feet) < 1.4;
    for (let i = 0; i < this.placedDoors.length; i++) {
      const door = this.placedDoors[i];
      const previous = door.state;
      const internal=i!==this.map.boardingDoorIndex;
      if(internal && i!==this.recovery?.pendingEntrance && this.delivery?.wantsDoor(i))door.open();
      door.update(dt, nearPlayer, this.isAutomaticDoor(i) ? player.feet : undefined);
      if ((previous === 'closed' || previous === 'closing') && door.state === 'opening') this.onSound('doorOpen',door.position);
      if (previous === 'open' && door.state === 'closing') this.onSound('doorClose',door.position);
    }
    const showRepairs=hammerSelected && this.canMaintain && !this.carry.item && !this.rooms.activeControl;
    this.doors.showRepairPreviews(player.feet,showRepairs);
    this.defenses.showRepairPreviews(player.feet,showRepairs);
    if(this.trashAirlock && this.manualStart)
      this.trashAirlock.allowEmptyLaunch=phase==='objectives' && this.cleanup.canConfirm && this.scenario.canConfirmLaunch;
    this.trashAirlock?.update(dt, nearPlayer);
    if(this.tutorial){
      if(this.tutorial.step==='collect' && !this.debris.cleanupCount && this.vacuum!.isEmpty){
        const {x,z}=this.placedDoors[0].position;
        const {offsetXMeters,offsetZMeters}=tutorialRules.fallbackDebris;
        restoreDebris(this.scene,this.debris,offsetXMeters.map(dx=>[x+dx,0,z+offsetZMeters]));
      }
      this.tutorial.advance(dt,{
        feet:player.feet,slot:this.player.equipment.selectedId,carrying:!!this.carry.item,
        shop:this.shop,ammo:this.ammo,turrets:this.placedTurrets,airlock:this.trashAirlock!,
        waves:this.waves,cleanup:this.cleanup,
        doorDamaged:this.placedDoors[0].isDamaged
      });
    }
  }

  get tutorialTarget():Vector3|undefined{
    switch(this.tutorial?.step){
      case 'intro':case 'shop':case 'buyTurret':return this.shop.buttonPosition;
      case 'takeKit':case 'takeSecond':return this.shop.kitPosition ?? this.shop.buttonPosition;
      case 'open':case 'close':return this.trashAirlock!.innerDoor.interactionTarget;
      case 'unload':return this.trashAirlock!.chamberTarget;
      case 'eject':return this.trashAirlock!.buttonPosition;
      case 'buyAmmo':return this.ammo.depot?.visual.button;
      case 'takeAmmo':return this.ammo.cratePosition;
      case 'deliver':return this.placedTurrets[0].position.add(new Vector3(0,1,0));
      case 'repair':return this.placedDoors[0].position.add(new Vector3(0,1.35,0));
      case 'navigate':return this.navigation?.target;
    }
  }

  updateBuilding(dt: number, position: Vector3, aim: Ray, heldItem?: HandItem): InteractionActions {
    this.shop.updatePlacement(position, aim);
    const action = this.interactions.getInteractions(position, aim, heldItem);
    this.shop.show(dt, position, action, this.optionalPurchaseCoins);
    this.ammo.show(dt, position, action, this.defenses.ammoZones, this.optionalPurchaseCoins);
    return action;
  }

  dispose(): void {
    this.visibility?.dispose();
    this.map.disposePassages();
    this.navigationVisual?.dispose();
    this.info?.dispose();
    this.delivery?.dispose();
    this.boardingLock?.dispose();
    this.boardingShip?.dispose();
    this.zombies.dispose();
    this.throws.dispose();
    this.rooms.dispose();
    this.defenses.dispose();
    this.doors.dispose();
    this.debris.clear();
    this.trashAirlock?.dispose();
    this.coins.dispose();
    this.carry.release();
    this.shop.dispose();
    this.ammo.dispose();
  }
}
