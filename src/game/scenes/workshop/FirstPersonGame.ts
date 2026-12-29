import { observe } from '../../shared/combatProbe';
import type { LevelResult, RefitPose } from '../../levels/LevelResult';
import { simulationConfig } from './config';
import { CampaignSession } from './CampaignSession';
import { GalaxyMap } from '../../ui/navigation/GalaxyMap';
import { PoseTuningController } from '../../ui/debug/PoseTuningController';
import { WorkshopAssets } from './WorkshopAssets';
import { WorldDamageTargets } from '../../systems/destruction/WorldDamageTargets';
import { Color3, Color4, DirectionalLight, Engine, HemisphericLight, Ray, Scene, Vector3 } from '@babylonjs/core';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import HavokPhysics from '@babylonjs/havok';
import { PlayerCharacter } from '../../entities/player/PlayerCharacter';
import { CubeBlaster } from '../../entities/weapons/variants/cubeBlaster/CubeBlaster';
import { CubeBlasterView } from '../../entities/weapons/variants/cubeBlaster/view/CubeBlasterView';
import { InteractionHandView } from '../../entities/player/interactionHand/InteractionHandView';
import { vacuumButtonHandConfig } from '../../entities/player/interactionHand/config';
import { hammerConfig } from '../../entities/weapons/variants/hammer/config';
import { Hammer } from '../../entities/weapons/variants/hammer/Hammer';
import { HammerView } from '../../entities/weapons/variants/hammer/view/HammerView';
import { hammerVisualConfig } from '../../entities/weapons/variants/hammer/view/visualConfig';
import { Vacuum } from '../../entities/weapons/variants/vacuum/Vacuum';
import { VacuumView } from '../../entities/weapons/variants/vacuum/view/VacuumView';
import { PlayerEquipment } from '../../entities/weapons/PlayerEquipment';
import { HeldItemMotion } from '../../entities/weapons/view/heldItemMotion/HeldItemMotion';
import { type EquipmentSlotId, WeaponSlot } from '../../entities/weapons/WeaponSlot';
import { ProjectileSystem } from '../../systems/projectiles/ProjectileSystem';
import { ProjectileSpawner } from '../../systems/projectiles/ProjectileSpawner';
import { Workshop } from './Workshop';
import { PlayerProfile } from '../../data/profile/PlayerProfile';
import { graphicsSettings } from '../../data/settings/GraphicsSettings';
import { SandboxController } from '../../levels/sandbox/SandboxController';
import { SandboxPanel } from '../../ui/sandbox/SandboxPanel';
import { RunHud } from '../../ui/RunHud';
import { LevelResultScreen } from '../../ui/LevelResultScreen';
import type { LevelDefinition } from '../../levels/LevelDefinition';
import { WorldLabelsOverlay } from '../../ui/WorldLabelsOverlay';
import { SettingsScreen } from '../../ui/SettingsScreen';
import type { GameAudio } from '../../systems/audio/GameAudio';
import { texts } from '../../ui/texts';
import { InputController } from '../../systems/input/InputController';
import { requestMouseLock } from '../../systems/input/requestMouseLock';
import { renderingConfig } from './renderingConfig';
import { SpaceEnvironment } from '../../systems/environment/space/SpaceEnvironment';
import { EquipmentHud } from '../../ui/EquipmentHud';
import { TurretStatusHud } from '../../ui/TurretStatusHud';
import { ZombieExperimentHud } from '../../ui/ZombieExperimentHud';
import { TurretVisibilityHud } from '../../ui/TurretVisibilityHud';
import { FrameProfiler } from '../../ui/debug/FrameProfiler';
import { VacuumPoseTuner } from '../../ui/VacuumPoseTuner';
import { BlasterPoseTuner } from '../../ui/BlasterPoseTuner';
import { InteractionHandPoseTuner } from '../../ui/InteractionHandPoseTuner';
import { HammerPoseTuner } from '../../ui/HammerPoseTuner';
import type { ZombieVisualMode } from '../../entities/enemies/view/ZombieVisualMode';

const handPressActions = new Set(['cleanup', 'open', 'close', 'buy', 'launch', 'buyAmmo', 'drink']);
// Keep separate DEV experiments and their hotkeys out of the control series.
const devTools = import.meta.env.DEV && !new URLSearchParams(globalThis.location?.search).has('a1');

export class FirstPersonGame {
  private readonly events = new AbortController();
  private touchPlaying = false;
  private pausedFromTouch = false;
  private time = 0;

  static async create(canvas: HTMLCanvasElement, audio: GameAudio, level: LevelDefinition,
    profile: PlayerProfile, onResult: LevelResult, onMenu: () => void, saveProgress: () => void,
    rewarded?:()=>Promise<boolean>): Promise<FirstPersonGame> {
    const physics = await HavokPhysics();
    const engine = new Engine(canvas, true, { stencil: true });
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, renderingConfig.maxDevicePixelRatio));
    const scene = new Scene(engine);
    scene.clearColor = new Color4(...renderingConfig.clearColor);
    scene.enablePhysics(new Vector3(0, -simulationConfig.physicsGravityMps2, 0), new HavokPlugin(true, physics));
    scene.collisionsEnabled = true;
    const sky = new HemisphericLight('skylight', new Vector3(...renderingConfig.sky.direction), scene);
    sky.intensity = renderingConfig.sky.intensity;
    sky.groundColor = new Color3(...renderingConfig.sky.groundColor);
    const sun = new DirectionalLight('workshop-light', new Vector3(...renderingConfig.sun.direction), scene);
    sun.intensity = renderingConfig.sun.intensity;
    sun.onDisposeObservable.addOnce(graphicsSettings.subscribe(simplified => sun.setEnabled(!simplified)));
    let game: FirstPersonGame | undefined;
    try {
      const experimentEnabled = (devTools && !level.sandbox) || new URLSearchParams(location.search).has('zombieExperiment');
      const assets = await WorkshopAssets.load(scene, level);
      game = new FirstPersonGame(canvas, engine, scene, audio, level, profile, onResult, onMenu, saveProgress,
        assets, experimentEnabled, rewarded);
      await scene.whenReadyAsync();
      return game;
    } catch (error) {
      if (game) game.dispose();
      else engine.dispose();
      throw error;
    }
  }

  private readonly player: PlayerCharacter;
  private readonly heldItemMotion: HeldItemMotion;
  private readonly environment: SpaceEnvironment;
  private readonly workshop: Workshop;
  private readonly projectiles: ProjectileSystem;
  private readonly damage = new WorldDamageTargets();
  private readonly hud: RunHud;
  private equipmentHud!: EquipmentHud;
  private turretStatusHud!: TurretStatusHud;
  private readonly worldLabels: WorldLabelsOverlay;
  private readonly campaign?:CampaignSession;
  private readonly galaxyMap?:GalaxyMap;
  private readonly settings: SettingsScreen;
  private readonly sandbox?: SandboxController;
  private readonly sandboxPanel?: SandboxPanel;
  private repairPending=false;
  private readonly input: InputController;
  private readonly zombieExperimentHud?: ZombieExperimentHud;
  private readonly turretVisibilityHud?: TurretVisibilityHud;
  private readonly frameProfiler?: FrameProfiler;
  private readonly handView?: InteractionHandView;
  private readonly vacuumHandView?: InteractionHandView;
  private readonly tuning?: PoseTuningController;
  private defeat?: LevelResultScreen;
  private rescuing=false;

  private constructor(private readonly canvas: HTMLCanvasElement, private readonly engine: Engine,
    private readonly scene: Scene, private readonly audio: GameAudio, readonly level: LevelDefinition,
    private readonly profile: PlayerProfile, private readonly onResult: LevelResult,
    private readonly onMenu: () => void, private readonly saveProgress: () => void,
    private readonly assets: WorkshopAssets, experimentEnabled: boolean, private readonly rewarded?:()=>Promise<boolean>) {
    this.environment = new SpaceEnvironment(scene);
    this.player = new PlayerCharacter(scene, new Vector3(...level.playerSpawn));
    this.player.camera.rotation.y = level.playerSpawnYaw ?? 0;
    scene.activeCamera = this.player.camera;
    this.heldItemMotion = new HeldItemMotion(scene, this.player.camera);
    const perf = new URLSearchParams(location.search).get('perf');
    if (perf !== 'off') this.frameProfiler = new FrameProfiler(engine, perf === 'visible');
    const damage = this.damage;
    this.projectiles = new ProjectileSystem(scene, {
      directHit: (contact, impact) => damage.hit(contact, impact.source===this.player && impact.weapon==='blaster'
        ? {...impact,damage:this.workshop.buffs.blasterDamage(impact.damage)} : impact),
      worldHit: (contact, impact) => damage.hit(contact, impact, false),
      targetsInBlast: (contact, radius) => damage.targetsInBlast(contact, radius)
    }, point => this.audio.play('impact', point), mesh => damage.isEnemyHitMesh(mesh));
    const initialZombieMode: ZombieVisualMode = assets.zombie || assets.flyZombie || assets.chefZombie || assets.tankZombie ? 'imported-animated' : 'procedural';
    this.workshop = new Workshop(scene, this.projectiles, damage, this.profile, level, () => this.lose(), (sound, point) => this.audio.play(sound, point),
      { asset: assets.zombie, flyAsset: assets.flyZombie, chefAsset:assets.chefZombie, tankAsset:assets.tankZombie,
        mode: initialZombieMode, destructionEnabled: true },
      assets, this.heldItemMotion.anchor, this.player,
      {camera:this.player.camera,health:()=>this.player.health/this.player.maxHealth,saveProgress,
        createWorldLoop:this.audio.createWorldLoop},this.audio.syncDockingSound,this.frameProfiler);
    this.hud = new RunHud(level,this.workshop.cleanup);
    this.frameProfiler?.attach(this.workshop.statistics,scene,this.hud.root,this.hud.fps);
    this.worldLabels = new WorldLabelsOverlay(scene, this.workshop);
    this.input = new InputController(canvas,this.hud.root);
    if (assets.hand)
      this.handView = new InteractionHandView(scene, this.heldItemMotion.anchor, assets.hand.instantiate());
    const blasterView = new CubeBlasterView(scene, this.heldItemMotion.anchor, assets.blaster?.instantiate());
    const hammerView = new HammerView(scene, this.heldItemMotion.anchor, assets.hammer?.instantiate());
    const vacuumView = new VacuumView(scene, this.heldItemMotion.anchor, assets.vacuum?.instantiate());
    vacuumView.update(0, engine.getAspectRatio(this.player.camera));
    if (assets.vacuumHand)
      this.vacuumHandView = new InteractionHandView(scene, this.heldItemMotion.anchor,
        assets.vacuumHand.instantiate(), vacuumButtonHandConfig, () => vacuumView.buttonWorldPosition);
    this.vacuumHandView?.update(0);
    const vacuum = new Vacuum(vacuumView, this.workshop.collector);
    const slots = [
      new WeaponSlot('primary', 1, new CubeBlaster(
        new ProjectileSpawner(blasterView.muzzle, this.projectiles, this.player), blasterView,
        mesh => damage.isLivingEnemyMesh(mesh))),
      new WeaponSlot('maintenance', 2, new Hammer(hammerView, {
        strike: (context, config) => {
          const hammer = this.workshop.hammer;
          // The swing reaches full extension halfway through the animation.
          const contactDelay = hammerVisualConfig.swingDurationSeconds / 2;
          const applied = hammer.strike(context, config, this.player.feet, (effect, point) => {
            if (effect === 'repair') return this.audio.play('repair', point, contactDelay);
            this.audio.play('hammerSwing');
            this.audio.play(effect === 'enemyHit' ? 'hammerZombieHit' : 'hammerHit', point, contactDelay);
          });
          if (!applied) {
            this.audio.play('hammerSwing');
            const point = hammer.solidContact(context.aimRay, config.meleeRange);
            if (point) this.audio.play('hammerHit', point, contactDelay);
          }
          return applied;
        }
      })),
      new WeaponSlot('cleanup', 3, vacuum),
    ] as const;
    this.player.setEquipment(new PlayerEquipment(slots, 'primary'));
    this.workshop.registerVacuum(vacuum);
    this.refreshLoadout();
    this.settings = new SettingsScreen(this.hud.root,audio,this.input.sensitivity,exit=>this.openSettings(exit),()=>{
      audio.unlock();
      void this.play(this.pausedFromTouch).catch(()=>{
        document.querySelector<HTMLElement>('#status')!.textContent=texts.pointerLockError;
      });
    },onMenu,()=>{
      const point=this.workshop.recoveryPoint(this.player.feet);
      const control=this.workshop.rooms.activeControl;
      if(!point || (control && !control.tryLeave()))return false;
      this.player.teleport(point);
      return true;
    });
    if(this.workshop.navigation) {
      this.environment.followOrbit(this.workshop.navigation.travel, this.workshop.layout.center('core'));
      const resume=()=>{void this.play(this.pausedFromTouch).catch(()=>this.settings.open());};
      if(level.campaign){
        this.campaign=new CampaignSession(level.campaign,this.workshop,this.player,saveProgress,()=>{
          this.pausedFromTouch=this.touchPlaying;
          this.touchPlaying=false;
          if(document.pointerLockElement===this.canvas)document.exitPointerLock();
          this.syncInput();
        },resume,refit=>{
          const {x,y,z}=this.player.feet,rotation=this.player.camera.rotation;
          this.onResult(true,refit ? {feet:[x,y,z],yaw:rotation.y,pitch:rotation.x,
            equipment:this.player.equipment.selectedId,touch:this.pausedFromTouch} : undefined);
        },()=>this.refreshLoadout(),rewarded);
      }
      this.galaxyMap=new GalaxyMap(this.workshop.navigation.travel,resume,this.campaign,()=>this.audio.play('planetJump'));
    }
    if ((devTools && !level.sandbox) || new URLSearchParams(location.search).has('turretDebug'))
      this.turretVisibilityHud = new TurretVisibilityHud(this.workshop.defenses);
    if (experimentEnabled)
      this.zombieExperimentHud = new ZombieExperimentHud(engine, scene, this.workshop.zombies, this.workshop.statistics, initialZombieMode, true);
    if (devTools && level.id!=='tutorial' && !level.sandbox) {
      const tuning = this.tuning = new PoseTuningController({
        playing: () => this.playing,
        canOpen: () => !this.defeat && !this.settings.isOpen && !(this.galaxyMap?.isOpen || this.campaign?.isOpen),
        pause: () => {
          if (document.pointerLockElement === canvas) document.exitPointerLock();
          this.syncInput();
        },
        resume: () => this.play(false),
        resumeFailed: () => { document.querySelector<HTMLElement>('#status')!.textContent = texts.pointerLockError; }
      }, this.events.signal);
      const select = (id: EquipmentSlotId) => {
        this.player.equipment.select(id, false);
        this.equipmentHud.update(this.player.equipment, this.workshop.canMaintain);
      };
      if (assets.vacuum) tuning.register('F7', (open, close) => new VacuumPoseTuner(vacuumView, open, close));
      if (assets.blaster) tuning.register('F6', (open, close) => new BlasterPoseTuner(blasterView, open, close),
        { select: () => select('primary') });
      if (assets.hammer) tuning.register('F3', (open, close) => new HammerPoseTuner(hammerView, open, close),
        { select: () => select('maintenance') });
      const hand = this.handView;
      if (hand) tuning.register('F1', (open, close) => new InteractionHandPoseTuner(hand, open, close), {
        preview: enabled => {
          hand.setPreview(enabled);
          if (enabled) this.player.equipment.updateViews(0, engine.getAspectRatio(this.player.camera), false);
        }
      });
      const vacuumHand = this.vacuumHandView;
      if (vacuumHand) tuning.register('F2', (open, close) => new InteractionHandPoseTuner(vacuumHand, open, close,
        { storageKey: 'kubotseh-vacuum-button-hand-pose-v1', shortcut: 'F2', label: 'Рука пылесоса', className: 'vacuum-hand-pose' }),
        {
          available: () => this.workshop.canMaintain, select: () => select('cleanup'),
          preview: enabled => vacuumHand.setPreview(enabled)
        });
    }
    if(level.sandbox){
      this.sandbox=new SandboxController(level.sandbox,this.workshop,this.player,()=>this.onResult(false));
      this.sandboxPanel=new SandboxPanel(this.sandbox,()=>{
        this.touchPlaying=false;
        if(document.pointerLockElement===canvas)document.exitPointerLock();
        this.syncInput();
      },touch=>this.play(touch),this.onMenu,()=>!this.settings.isOpen && !this.galaxyMap?.isOpen);
    }
    this.hud.update(this.player,this.workshop.core,this.profile,this.workshop.runProfile,this.workshop.waves,this.workshop.scenario);
    this.equipmentHud.update(this.player.equipment, this.workshop.canMaintain,this.workshop.tutorial?.lockedSlot);
    this.turretStatusHud.update();
    const opts = { signal: this.events.signal };
    if (devTools) window.addEventListener('keydown', event => {
      if (event.code !== 'F4' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (!this.playing && !this.settings.isOpen) return;
      event.preventDefault();
      if (!this.settings.isOpen) this.openSettings();
      void this.settings.toggleMixer(audio);
    }, opts);
    document.addEventListener('pointerlockchange', () => {
      const wasPlaying = document.body.classList.contains('playing');
      this.syncInput();
      if (wasPlaying && !this.playing && !this.defeat && !this.tuning?.isOpen && !(this.galaxyMap?.isOpen || this.campaign?.isOpen) && document.hasFocus())
        this.settings.open();
    }, opts);
    window.addEventListener('blur', () => {
      this.touchPlaying = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      this.syncInput();
    }, opts);
    window.addEventListener('resize', () => this.resizeRenderer(), opts);
    this.player.equipment.updateViews(0, engine.getAspectRatio(this.player.camera), true);
  }

  private resizeRenderer(): void {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, renderingConfig.maxDevicePixelRatio);
    this.engine.setHardwareScalingLevel(1 / pixelRatio);
    this.engine.resize();
  }

  private refreshLoadout(){
    const {equipment}=this.player;
    const {throwable,consumable}=this.workshop.rooms;
    if(throwable && !equipment.slots.some(s=>s.id==='throwable'))equipment.add(new WeaponSlot('throwable',4,throwable));
    if(consumable && !equipment.slots.some(s=>s.id==='consumable'))equipment.add(new WeaponSlot('consumable',5,consumable));
    this.equipmentHud?.dispose();
    this.turretStatusHud?.dispose();
    this.equipmentHud = new EquipmentHud(this.hud.root,equipment,id=>{
      if(this.playing && !this.workshop.rooms.activeControl && this.canSelect(id))
        this.switchEquipment(id);
    });
    this.turretStatusHud = new TurretStatusHud(this.hud.root,this.workshop.placedTurrets,this.workshop.layout);
  }

  private suspended = false;
  setSuspended(value:boolean) {
    if(this.suspended === value)return;
    this.suspended = value;
    this.syncInput();
  }
  saveCheckpoint(){this.campaign?.save();}
  private get playing(): boolean {
    if(this.suspended)return false;
    return !this.defeat && !this.sandboxPanel?.isOpen && !(this.galaxyMap?.isOpen || this.campaign?.isOpen) && (this.touchPlaying || document.pointerLockElement === this.canvas);
  }

  resumeRefit(pose:RefitPose){
    this.player.teleport(new Vector3(...pose.feet));
    this.player.camera.rotation.set(pose.pitch,pose.yaw,0);
    this.player.selectEquipment(pose.equipment,false);
  }

  async play(touch: boolean): Promise<void> {
    if (this.defeat || this.sandboxPanel?.isOpen || (this.galaxyMap?.isOpen || this.campaign?.isOpen)) return;
    this.audio.unlock();
    this.player.camera.getViewMatrix(true);
    this.audio.spatial.update(this.player.camera.globalPosition, this.player.camera.rotation.y);
    this.pausedFromTouch = touch;
    this.touchPlaying = touch;
    this.input.setMode(touch ? 'mobile' : 'desktop');
    this.frameProfiler?.setTouchMode(touch);
    if (!touch && document.pointerLockElement !== this.canvas) {
      await requestMouseLock(this.canvas);
    }
    this.syncInput();
    this.settings.close();
    document.querySelector<HTMLElement>('#status')!.textContent = '';
  }

  private syncInput(): void {
    this.audio.setWorldLoopsPaused(!this.playing);
    this.audio.setMusicDucked(!this.playing || !!this.tuning?.isOpen);
    this.audio.setFootsteps(false);
    this.audio.setVacuumActive(false,true);
    this.player.cancelPrimaryAction();
    this.repairPending=false;
    this.input.reset();
    this.input.setPlaying(this.playing);
    document.body.classList.toggle('playing', this.playing);
    document.body.classList.toggle('touch-playing', this.touchPlaying);
  }

  private openSettings(exit=false): void {
    if (this.defeat || this.sandboxPanel?.isOpen || this.settings.isOpen || (this.galaxyMap?.isOpen || this.campaign?.isOpen)) return;
    this.tuning?.hide();
    this.pausedFromTouch = this.touchPlaying;
    this.touchPlaying = false;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.syncInput();
    this.settings.open(exit);
  }

  start(onReady?:(world:Workshop,player:PlayerCharacter,session:CampaignSession)=>void,
    onPlaying?:(playing:boolean)=>void): void {
    this.campaign?.start();
    if(import.meta.env.DEV && this.campaign)onReady?.(this.workshop,this.player,this.campaign);
    this.engine.runRenderLoop(() => {
      onPlaying?.(this.playing && !this.tuning?.isOpen && !this.settings.isOpen);
      if(this.suspended)return;
      // The modal owns the screen. Keep the last 3D frame until play resumes.
      if ((this.galaxyMap?.isOpen || this.campaign?.isOpen)) return;
      const profiler = this.frameProfiler;
      profiler?.beginFrame();
      const elapsedMs = this.engine.getDeltaTime();
      this.hud.showFps(this.engine.getFps(), elapsedMs);
      const dt = Math.min(simulationConfig.maxStepSeconds, elapsedMs / 1000);
      let started = profiler?.stamp() ?? 0;
      this.environment.update(dt);
      if (profiler) profiler.add('world', profiler.stamp() - started);
      started = profiler?.stamp() ?? 0;
      this.player.equipment.updateViews(dt, this.engine.getAspectRatio(this.player.camera),
        !this.workshop.carry.item && !this.workshop.rooms.activeControl);
      if (profiler) profiler.add('heldItem', profiler.stamp() - started);
      if (this.playing) {
        started = profiler?.stamp() ?? 0;
        this.time += dt;
        const look = this.input.consumeLook();
        const control=this.workshop.rooms.activeControl;
        if (!control && (look.x || look.y)) this.player.look(look.x, look.y);
        if (this.input.consume('pause')) {
          this.openSettings();
          if (profiler) profiler.add('player', profiler.stamp() - started);
          started = profiler?.stamp() ?? 0;
          this.scene.render();
          if (profiler) { profiler.add('render', profiler.stamp() - started); profiler.endFrame(); }
          return;
        }
        this.consumeEquipmentSelection(!!control);
        let presses=this.input.consumePrimaryPresses();
        if(this.input.consume('repair') && !control && this.repairPrice()!==undefined){
          this.switchEquipment('maintenance', false);
          this.repairPending=true;
        }
        // Wait for the normal equip animation, then recheck the aim before striking.
        if(this.repairPending && !this.player.equipment.switching){
          this.repairPending=false;
          if(!control && this.player.equipment.selectedId==='maintenance' && this.repairPrice()!==undefined)++presses;
        }
        const confirm=this.input.consume('confirm');
        const interact=this.input.consume('interact');
        if(control || !interact)observe?.({kind:'step',dt});
        if (control) {
          control.control(dt,{dx:look.x,dy:look.y,x:this.input.moveX,z:this.input.moveZ,
            primary:this.input.primaryAction || presses>0,confirm,exit:interact});
        } else if (interact) {
          const aim = this.getAimRay();
          const action = this.workshop.interactions.getInteractions(this.player.feet, aim, this.player.equipment.selectedSlot.item);
          if(action.e==='navigate' && this.galaxyMap) {
            this.pausedFromTouch=this.touchPlaying;
            this.touchPlaying=false;
            this.galaxyMap.open();
            if(document.pointerLockElement===this.canvas) document.exitPointerLock();
            this.syncInput();
            profiler?.endFrame();
            return;
          }
          observe?.({kind:'step',dt});
          const interacted=this.workshop.interactions.tryInteract(this.player.feet, aim, this.player.equipment.selectedSlot.item);
          if (interacted && action.e==='ingredient') this.player.selectEquipment('consumable', this.input.primaryAction);
          if (interacted && action.e && handPressActions.has(action.e) && this.handView) {
            this.player.cancelPrimaryAction();
            this.handView.press(action.ePosition, this.player.camera);
            this.player.equipment.updateViews(0, this.engine.getAspectRatio(this.player.camera),
              !this.workshop.carry.item);
          }
        }
        const busy=!!control || !!this.workshop.rooms.activeControl;
        if (this.input.consume('purchase') && !busy) this.workshop.interactions.tryPurchase(this.player.feet, this.getAimRay());
        if (this.input.consume('alternate') && !busy) this.workshop.interactions.tryAlternate(this.player.feet, this.getAimRay());
        const environment=this.workshop.rooms.playerEffect;
        if (busy) this.player.stopMovement();
        else this.player.move(this.input.moveX, this.input.moveZ, dt,
          this.workshop.movementBlockers(this.player.feet),
          this.workshop.buffs.speedMultiplier*(environment?.speedMultiplier ?? 1));
        if (profiler) profiler.add('player', profiler.stamp() - started);
        started = profiler?.stamp() ?? 0;
        this.handView?.update(dt);
        this.heldItemMotion.update(dt, this.player.movementSpeedRatio, environment?.shiver);
        this.player.bodyView.update(dt,this.heldItemMotion.walkPhase,!busy);
        this.player.camera.getViewMatrix();
        this.audio.spatial.update(this.player.camera.globalPosition, this.player.camera.rotation.y);
        this.workshop.carry.item?.updateCarry?.(dt, this.player.movementSpeedRatio);
        if (profiler) profiler.add('heldItem', profiler.stamp() - started);
        started = profiler?.stamp() ?? 0;
        this.projectiles.update(dt);
        if (profiler) profiler.add('projectiles', profiler.stamp() - started);
        started = profiler?.stamp() ?? 0;
        const used = this.player.updatePrimaryAction(this.input.primaryAction,
          !busy && !this.workshop.carry.item && !this.handView?.isShowing && (this.workshop.tutorial?.canUseItem ?? true), this.time, dt,
          presses, this.input.allowAutoFire && this.damage.hasActors, this.input.consume('primaryRelease'));
        if (used && this.player.equipment.selectedId === 'primary') this.audio.play('shot');
        if (profiler) profiler.add('heldItem', profiler.stamp() - started);
        const playerHealth = this.player.health;
        const trackedBefore = profiler?.worldTrackedMs ?? 0;
        started = profiler?.stamp() ?? 0;
        this.workshop.update(dt, this.player, this.time, this.player.equipment.selectedSlot.item instanceof Hammer);
        if(this.rescuing && !this.workshop.waves.inCombat){
          this.rescuing=false;
          this.player.invulnerable=false;
        }
        this.audio.setMusicMode(this.workshop.waves.inCombat && !this.defeat ? 'attack' : 'lobby');
        this.hud.showFrost(this.workshop.rooms.playerEffect?.frostOpacity ?? 0);
        if (profiler) profiler.add('world', profiler.stamp() - started - (profiler.worldTrackedMs - trackedBefore));
        started = profiler?.stamp() ?? 0;
        if (this.player.health < playerHealth) this.audio.play('hurt');
        this.player.setHealthMultiplier(this.workshop.buffs.healthMultiplier);
        this.enforceEquipmentAvailability();
        this.equipmentHud.update(this.player.equipment, this.workshop.canMaintain,this.workshop.tutorial?.lockedSlot);
        this.turretStatusHud.update();
        this.hud.update(this.player,this.workshop.core,this.profile,this.workshop.runProfile,this.workshop.waves,
          this.workshop.scenario,this.turretStatusHud.ammoNotice,dt,this.workshop.tutorialTarget);
        if(this.sandbox){
          if(this.sandbox.update(dt))this.sandboxPanel!.open();
        }
        else if (this.player.isDead) this.lose();
        else this.campaign?.update();
        if (profiler) profiler.add('ui', profiler.stamp() - started);
        if(this.campaign?.isOpen){
          profiler?.endFrame();
          return;
        }
      } else {
        this.player.stopMovement();
        this.heldItemMotion.update(dt, 0);
        this.hud.showFrost(0);
      }
      this.audio.setFootsteps(this.playing && this.player.movementSpeedRatio>0);
      started = profiler?.stamp() ?? 0;
      const selectedItem = this.player.equipment.selectedSlot.item;
      const suctionActive = this.playing && selectedItem instanceof Vacuum && selectedItem.view.isSuctionActive;
      this.audio.setVacuumActive(suctionActive);
      this.vacuumHandView?.setHeld(suctionActive && !this.handView?.isShowing);
      this.vacuumHandView?.update(dt);
      if (profiler) profiler.add('heldItem', profiler.stamp() - started);
      started = profiler?.stamp() ?? 0;
      const mounted=!!this.workshop.rooms.activeControl;
      this.heldItemMotion.anchor.setEnabled(!mounted);
      const action = mounted ? {} : this.workshop.updateBuilding(this.playing ? dt : 0, this.player.feet, this.getAimRay(),
        this.player.equipment.selectedSlot.item);
      const mobile=this.input.mode==='mobile';
      this.hud.showDropHint(this.playing && !mobile && action.r==='drop');
      if(mobile && this.playing){
        this.input.setMobileActions({action,mounted,coins:this.workshop.runProfile.coins,
          available:this.workshop.optionalPurchaseCoins,repairPrice:mounted?undefined:this.repairPrice()});
      }
      const effect=this.workshop.rooms.playerEffect;
      this.hud.showBuff(this.workshop.buffs,!mobile && this.workshop.canMaintain ?
        this.workshop.rooms.repairPrice(this.getAimRay()) : undefined,(effect?.speedMultiplier ?? 1)<1,action.shopBlock,
        mounted ? undefined : this.workshop.recovery?.hint() ?? this.workshop.rooms.assistantHint(this.player.feet)
          ?? this.workshop.delivery?.hint(!!this.level.campaign?.active));
      this.worldLabels.update(this.player.feet,action,mobile,this.sandboxPanel?.editingRoom);
      this.turretVisibilityHud?.update();
      this.zombieExperimentHud?.update(dt);
      if (profiler) profiler.add('ui', profiler.stamp() - started);
      started = profiler?.stamp() ?? 0;
      this.workshop.dockingShake.render(this.player.camera);
      if (profiler) { profiler.add('render', profiler.stamp() - started); profiler.endFrame(); }
    });
  }

  dispose(): void {
    this.audio.setWorldLoopsPaused(true);
    this.audio.spatial.clear();
    this.audio.setMusicMode('lobby');
    this.audio.setMusicDucked(true);
    this.audio.setFootsteps(false);
    this.audio.setVacuumActive(false,true);
    this.sandboxPanel?.dispose();
    this.campaign?.dispose();
    this.events.abort();
    this.input.dispose();
    this.engine.stopRenderLoop();
    this.hud.dispose(); this.equipmentHud.dispose(); this.turretStatusHud.dispose();
    this.turretVisibilityHud?.dispose();
    this.frameProfiler?.dispose();
    this.zombieExperimentHud?.dispose();
    this.tuning?.dispose();
    this.galaxyMap?.dispose();
    this.worldLabels.dispose(); this.settings.dispose(); this.defeat?.dispose();
    this.player.equipment.dispose();
    this.handView?.dispose();
    this.vacuumHandView?.dispose();
    this.environment.dispose();
    this.workshop.dispose();
    this.projectiles.dispose();
    this.heldItemMotion.dispose();
    this.assets.dispose();
    this.engine.dispose();
  }

  private lose(): void {
    if(this.sandbox)return;
    if (this.defeat) return;
    this.settings.close();
    this.tuning?.hide();
    observe?.({kind:'lost'});
    const video=this.rewarded;
    const world=this.workshop;
    const restore=world.tutorial ? undefined : this.level.campaign?.end(!!video && world.waves.inCombat);
    this.audio.setMusicMode('lobby');
    this.audio.play('lose');
    const completed = this.workshop.scenario.defeatCompletesLevel;
    if (completed) {
      this.level.recordCompletion?.(this.profile);
      this.saveProgress();
    }
    const rescue=restore && video ? {
      claim:async ()=>{
        if(!await video() || this.events.signal.aborted || !world.waves.cancelRemainingLandings())return false;
        restore();
        world.zombies.clearAttackers();
        world.core.rescue();
        this.player.health=Math.max(1,this.player.health);
        this.rescuing=true;
        this.player.invulnerable=true;
        return true;
      },
      resume:()=>{
        this.defeat?.dispose();
        this.defeat=undefined;
        void this.play(this.pausedFromTouch).catch(()=>this.settings.open());
      }
    } : undefined;
    this.defeat = new LevelResultScreen(completed, () => this.onResult(completed || (this.level.id==='tutorial' && !this.workshop.tutorial)), this.onMenu,rescue);
    this.touchPlaying = false; this.syncInput();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private getAimRay(): Ray {
    this.player.camera.getViewMatrix(true);
    return this.player.camera.getForwardRay(undefined, undefined, this.player.camera.globalPosition);
  }

  private repairPrice(){
    if(this.workshop.tutorial && this.workshop.tutorial.step!=='repair')return;
    if(!this.workshop.canMaintain || this.workshop.carry.item)return;
    const ray=this.getAimRay();
    if(this.workshop.hammer.canRepairFixture(ray,hammerConfig.meleeRange,this.player.feet))return 0;
    return this.workshop.rooms.repairPrice(ray,hammerConfig.meleeRange);
  }

  private canSelect(id:EquipmentSlotId){
    const lock=this.workshop.tutorial?.lockedSlot;
    return (!lock || id===lock) && (id!=='cleanup' || this.workshop.canMaintain);
  }

  private switchEquipment(id: EquipmentSlotId, primaryPressed = this.input.primaryAction): void {
    if (this.player.selectEquipment(id, primaryPressed)) this.audio.play('weaponSwitch');
  }

  private consumeEquipmentSelection(blocked:boolean): void {
    const commands: readonly [Parameters<InputController['consume']>[0], EquipmentSlotId][] = [
      ['selectPrimary', 'primary'], ['selectMaintenance', 'maintenance'], ['selectCleanup', 'cleanup'],
      ['selectThrowable','throwable'], ['selectConsumable','consumable']
    ];
    for (const [command, id] of commands) {
      if (!this.input.consume(command) || blocked || !this.canSelect(id)) continue;
      this.switchEquipment(id);
    }
  }

  private enforceEquipmentAvailability(): void {
    if (!this.player.equipment.selectedSlot.item.selectable ||
        this.player.equipment.selectedId === 'cleanup' && !this.workshop.canMaintain)
      this.switchEquipment('primary');
  }
}
