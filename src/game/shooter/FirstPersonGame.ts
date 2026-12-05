import { Color3, Color4, DirectionalLight, Engine, HemisphericLight, Ray, Scene, Vector3 } from '@babylonjs/core';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import HavokPhysics from '@babylonjs/havok';
import { PlayerCharacter } from '../entities/player/PlayerCharacter';
import { CubeBlaster } from '../entities/weapons/cubeBlaster/CubeBlaster';
import { CubeBlasterView } from '../entities/weapons/cubeBlaster/CubeBlasterView';
import { ImportedBlasterAsset } from '../entities/weapons/cubeBlaster/ImportedBlasterAsset';
import { ImportedInteractionHandAsset } from '../entities/player/interactionHand/ImportedInteractionHandAsset';
import { InteractionHandView } from '../entities/player/interactionHand/InteractionHandView';
import { vacuumButtonHandConfig } from '../entities/player/interactionHand/config';
import { Hammer } from '../entities/weapons/hammer/Hammer';
import { HammerView } from '../entities/weapons/hammer/HammerView';
import { ImportedHammerAsset } from '../entities/weapons/hammer/ImportedHammerAsset';
import { Vacuum } from '../entities/weapons/vacuum/Vacuum';
import { VacuumView } from '../entities/weapons/vacuum/VacuumView';
import { ImportedVacuumAsset } from '../entities/weapons/vacuum/ImportedVacuumAsset';
import { PlayerEquipment } from '../entities/weapons/PlayerEquipment';
import { HeldItemMotion } from '../entities/weapons/heldItemMotion/HeldItemMotion';
import { type EquipmentSlotId, WeaponSlot } from '../entities/weapons/WeaponSlot';
import { ProjectileSystem } from './ProjectileSystem';
import { ProjectileSpawner } from './ProjectileSpawner';
import { Workshop } from './Workshop';
import { PlayerProfile } from '../profile/PlayerProfile';
import { RunHud } from '../ui/RunHud';
import { LevelResultScreen } from '../ui/LevelResultScreen';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { WorldLabelsOverlay } from '../ui/WorldLabelsOverlay';
import { SettingsScreen } from '../ui/SettingsScreen';
import type { GameAudio } from '../audio/GameAudio';
import { texts } from '../ui/texts';
import { InputController } from '../input/InputController';
import { renderingConfig } from './renderingConfig';
import { SpaceEnvironment } from '../environment/space/SpaceEnvironment';
import { EquipmentHud } from '../ui/EquipmentHud';
import { TurretStatusHud } from '../ui/TurretStatusHud';
import { ImportedZombieAsset } from '../entities/enemies/voxelZombie/ImportedZombieAsset';
import { ImportedTurretAsset } from '../entities/turrets/cubeTurret/ImportedTurretAsset';
import { ZombieExperimentHud } from '../ui/ZombieExperimentHud';
import { TurretVisibilityHud } from '../ui/TurretVisibilityHud';
import { FrameProfiler } from '../debug/FrameProfiler';
import { VacuumPoseTuner } from '../ui/VacuumPoseTuner';
import { BlasterPoseTuner } from '../ui/BlasterPoseTuner';
import { InteractionHandPoseTuner } from '../ui/InteractionHandPoseTuner';
import { HammerPoseTuner } from '../ui/HammerPoseTuner';
import type { ZombieVisualMode } from '../entities/enemies/voxelZombie/ZombieVisualMode';

const handPressActions = new Set(['cleanup','open','close','buy','launch','buyAmmo']);

export class FirstPersonGame {
  private readonly events = new AbortController();
  private touchPlaying = false;
  private pausedFromTouch = false;
  private time = 0;

  static async create(canvas: HTMLCanvasElement, audio: GameAudio, level:LevelDefinition,
    profile:PlayerProfile,onResult:(completed:boolean)=>void,onMenu:()=>void,saveProgress:()=>void): Promise<FirstPersonGame> {
    const physics = await HavokPhysics();
    const engine = new Engine(canvas, true, { stencil: true });
    engine.setHardwareScalingLevel(1/Math.min(window.devicePixelRatio||1,renderingConfig.maxDevicePixelRatio));
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.28, 0.54, 0.55, 1);
    scene.enablePhysics(new Vector3(0, -12, 0), new HavokPlugin(true, physics));
    scene.collisionsEnabled = true;
    const sky = new HemisphericLight('skylight', new Vector3(-0.1, 1, -0.2), scene);
    sky.intensity = 0.95;
    sky.groundColor = new Color3(0.36, 0.43, 0.45);
    const sun = new DirectionalLight('workshop-light', new Vector3(0.52, -0.85, 0.48), scene);
    sun.intensity = 0.65;
    try {
      const experimentEnabled=import.meta.env.DEV || new URLSearchParams(location.search).has('zombieExperiment');
      const [importedTurret,importedZombie,importedVacuum,importedBlaster,importedHammer,importedHand,importedVacuumHand]=await Promise.all([
        ImportedTurretAsset.load(scene),
        ImportedZombieAsset.load(scene),
        ImportedVacuumAsset.load(scene),
        ImportedBlasterAsset.load(scene),
        ImportedHammerAsset.load(scene),
        ImportedInteractionHandAsset.load(scene),
        ImportedInteractionHandAsset.load(scene,vacuumButtonHandConfig.assetUrl)
      ]);
      const game = new FirstPersonGame(canvas, engine, scene, audio,level,profile,onResult,onMenu,saveProgress,
        importedTurret,experimentEnabled,importedZombie,importedVacuum,importedBlaster,importedHammer,importedHand,importedVacuumHand);
      await scene.whenReadyAsync();
      return game;
    } catch(error) { engine.dispose(); throw error; }
  }

  private readonly player: PlayerCharacter;
  private readonly heldItemMotion:HeldItemMotion;
  private readonly environment: SpaceEnvironment;
  private readonly workshop: Workshop;
  private readonly projectiles: ProjectileSystem;
  private readonly hud: RunHud;
  private readonly equipmentHud: EquipmentHud;
  private readonly turretStatusHud: TurretStatusHud;
  private readonly worldLabels: WorldLabelsOverlay;
  private readonly settings: SettingsScreen;
  private readonly settingsButton:HTMLButtonElement;
  private readonly input:InputController;
  private readonly zombieExperimentHud?:ZombieExperimentHud;
  private readonly turretVisibilityHud?:TurretVisibilityHud;
  private readonly frameProfiler?:FrameProfiler;
  private readonly vacuumPoseTuner?:VacuumPoseTuner;
  private readonly blasterPoseTuner?:BlasterPoseTuner;
  private readonly hammerPoseTuner?:HammerPoseTuner;
  private readonly handPoseTuner?:InteractionHandPoseTuner;
  private readonly handView?:InteractionHandView;
  private readonly vacuumHandPoseTuner?:InteractionHandPoseTuner;
  private readonly vacuumHandView?:InteractionHandView;
  private poseTuning=false;
  private defeat?: LevelResultScreen;

  private constructor(private readonly canvas: HTMLCanvasElement, private readonly engine: Engine,
    private readonly scene: Scene, private readonly audio: GameAudio, readonly level:LevelDefinition,
    private readonly profile:PlayerProfile,private readonly onResult:(completed:boolean)=>void,
    private readonly onMenu:()=>void,private readonly saveProgress:()=>void,
    private readonly importedTurret:ImportedTurretAsset,
    experimentEnabled=false,private readonly importedZombie?:ImportedZombieAsset,
    private readonly importedVacuum?:ImportedVacuumAsset,
    private readonly importedBlaster?:ImportedBlasterAsset,
    private readonly importedHammer?:ImportedHammerAsset,
    private readonly importedHand?:ImportedInteractionHandAsset,
    private readonly importedVacuumHand?:ImportedInteractionHandAsset) {
    this.environment = new SpaceEnvironment(scene);
    this.player = new PlayerCharacter(scene, new Vector3(...level.playerSpawn));
    scene.activeCamera = this.player.camera;
    if(import.meta.env.DEV || new URLSearchParams(location.search).has('perf'))
      this.frameProfiler=new FrameProfiler(engine);
    this.projectiles = new ProjectileSystem(scene, {
      directHit:(contact,impact)=>this.workshop.hit(contact,impact),
      worldHit:(contact,impact)=>this.workshop.hit(contact,impact,false),
      targetsInBlast:(contact,radius)=>this.workshop.targetsInBlast(contact,radius)
    },()=>this.audio.play('impact'),mesh=>this.workshop.isEnemyHitMesh(mesh));
    const initialZombieMode:ZombieVisualMode=importedZombie ? 'imported-animated' : 'procedural';
    this.workshop = new Workshop(scene,this.projectiles,this.profile,level,()=>this.lose(),sound=>this.audio.play(sound),
      {asset:importedZombie,mode:initialZombieMode,destructionEnabled:true},
      importedTurret,this.frameProfiler);
    this.frameProfiler?.attach(this.workshop);
    this.hud=new RunHud();
    this.worldLabels=new WorldLabelsOverlay(scene,this.workshop);
    this.input=new InputController(canvas);
    this.settings=new SettingsScreen(audio,this.input.sensitivity,()=>{
      audio.unlock();
      void this.play(this.pausedFromTouch).catch(()=>{
        document.querySelector<HTMLElement>('#status')!.textContent=texts.pointerLockError;
      });
    },onMenu);
    this.settingsButton=document.createElement('button');
    this.settingsButton.className='desktop-settings-button';
    this.settingsButton.type='button';
    this.settingsButton.textContent='⚙';
    this.settingsButton.setAttribute('aria-label',texts.settings);
    this.settingsButton.addEventListener('click',()=>this.openSettings(),{signal:this.events.signal});
    document.querySelector('#workshop')!.append(this.settingsButton);
    this.heldItemMotion=new HeldItemMotion(scene,this.player.camera);
    if(importedHand)
      this.handView=new InteractionHandView(scene,this.heldItemMotion.anchor,importedHand.instantiate());
    const blasterView=new CubeBlasterView(scene,this.heldItemMotion.anchor,importedBlaster?.instantiate());
    const hammerView=new HammerView(scene,this.heldItemMotion.anchor,importedHammer?.instantiate());
    const vacuumView=new VacuumView(scene,this.heldItemMotion.anchor,importedVacuum?.instantiate());
    vacuumView.update(0,engine.getAspectRatio(this.player.camera));
    if(importedVacuumHand)
      this.vacuumHandView=new InteractionHandView(scene,this.heldItemMotion.anchor,
        importedVacuumHand.instantiate(),vacuumButtonHandConfig,()=>vacuumView.buttonWorldPosition);
    this.vacuumHandView?.update(0);
    const vacuum=new Vacuum(vacuumView,{
      canCollect:()=>this.workshop.canUseVacuum,
      updateDestination:(destination,collector)=>this.workshop.updateDebrisCollection(destination,collector),
      collectMany:(context,destination,config,collector,limit,collected,cancelled)=>
        this.workshop.collectDebris(context,destination,config,collector,limit,collected,cancelled),
      cancel:collector=>this.workshop.cancelDebrisCollection(collector)
    });
    const slots=[
      new WeaponSlot('primary',1,new CubeBlaster(
        new ProjectileSpawner(blasterView.muzzle,this.projectiles,this.player),blasterView)),
      new WeaponSlot('maintenance',2,new Hammer(hammerView,{
        strike:(context,config)=>this.workshop.strikeWithHammer(context,config,this.player.feet)
      })),
      new WeaponSlot('cleanup',3,vacuum)
    ] as const;
    this.player.setEquipment(new PlayerEquipment(slots,'primary'));
    this.workshop.registerVacuum(vacuum);
    this.equipmentHud=new EquipmentHud(this.player.equipment);
    this.turretStatusHud=new TurretStatusHud(this.workshop);
    if(import.meta.env.DEV || new URLSearchParams(location.search).has('turretDebug'))
      this.turretVisibilityHud=new TurretVisibilityHud(this.workshop);
    if(experimentEnabled)
      this.zombieExperimentHud=new ZombieExperimentHud(engine,scene,this.workshop,initialZombieMode,true);
    if(importedVacuum && import.meta.env.DEV)
      this.vacuumPoseTuner=new VacuumPoseTuner(vacuumView,
        ()=>this.openVacuumPoseTuning(),()=>this.closeVacuumPoseTuning());
    if(importedBlaster && import.meta.env.DEV)
      this.blasterPoseTuner=new BlasterPoseTuner(blasterView,
        ()=>this.openBlasterPoseTuning(),()=>this.closeBlasterPoseTuning());
    if(importedHammer && import.meta.env.DEV)
      this.hammerPoseTuner=new HammerPoseTuner(hammerView,
        ()=>this.openHammerPoseTuning(),()=>this.closeHammerPoseTuning());
    if(this.handView && import.meta.env.DEV)
      this.handPoseTuner=new InteractionHandPoseTuner(this.handView,
        ()=>this.openHandPoseTuning(),()=>this.closeHandPoseTuning());
    if(this.vacuumHandView && import.meta.env.DEV)
      this.vacuumHandPoseTuner=new InteractionHandPoseTuner(this.vacuumHandView,
        ()=>this.openVacuumHandPoseTuning(),()=>this.closeVacuumHandPoseTuning(),
        {storageKey:'kubotseh-vacuum-button-hand-pose-v1',shortcut:'F2',
          label:'Рука пылесоса',className:'vacuum-hand-pose'});
    this.input.setEquipmentSlots(slots.map(slot=>({
      id:slot.id,order:slot.order,label:slot.item.config.displayName
    })));
    this.input.setSelectedEquipment(this.player.equipment.selectedId);
    this.input.setVacuumAvailable(this.workshop.canUseVacuum);
    this.equipmentHud.update(this.player.equipment,this.workshop.canUseVacuum);
    this.turretStatusHud.update();
    const opts = { signal: this.events.signal };
    document.addEventListener('pointerlockchange', () => {
      const wasPlaying=document.body.classList.contains('playing');
      this.syncInput();
      if (wasPlaying && !this.playing && !this.defeat && !this.poseTuning && document.hasFocus())
        this.settings.open();
    }, opts);
    window.addEventListener('keydown',event=>{
      if(event.code!=='F7' || event.repeat || !this.vacuumPoseTuner)return;
      event.preventDefault();
      if(this.vacuumPoseTuner.isOpen)this.closeVacuumPoseTuning();
      else if(this.playing)this.openVacuumPoseTuning();
    },opts);
    window.addEventListener('keydown',event=>{
      if(event.code!=='F6' || event.repeat || !this.blasterPoseTuner)return;
      event.preventDefault();
      if(this.blasterPoseTuner.isOpen)this.closeBlasterPoseTuning();
      else if(this.playing)this.openBlasterPoseTuning();
    },opts);
    window.addEventListener('keydown',event=>{
      if(event.code!=='F3' || event.repeat || !this.hammerPoseTuner)return;
      event.preventDefault();
      if(this.hammerPoseTuner.isOpen)this.closeHammerPoseTuning();
      else if(this.playing)this.openHammerPoseTuning();
    },opts);
    window.addEventListener('keydown',event=>{
      if(event.code!=='F1' || event.repeat || !this.handPoseTuner)return;
      event.preventDefault();
      if(this.handPoseTuner.isOpen)this.closeHandPoseTuning();
      else if(this.playing)this.openHandPoseTuning();
    },opts);
    window.addEventListener('keydown',event=>{
      if(event.code!=='F2' || event.repeat || !this.vacuumHandPoseTuner)return;
      event.preventDefault();
      if(this.vacuumHandPoseTuner.isOpen)this.closeVacuumHandPoseTuning();
      else if(this.playing)this.openVacuumHandPoseTuning();
    },opts);
    window.addEventListener('blur', () => {
      this.touchPlaying = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      this.syncInput();
    }, opts);
    window.addEventListener('resize', () => this.resizeRenderer(), opts);
    this.player.equipment.updateViews(0,engine.getAspectRatio(this.player.camera),true);
  }

  private resizeRenderer():void {
    const pixelRatio=Math.min(window.devicePixelRatio||1,renderingConfig.maxDevicePixelRatio);
    this.engine.setHardwareScalingLevel(1/pixelRatio);
    this.engine.resize();
  }

  private get playing(): boolean {
    return !this.defeat && (this.touchPlaying || document.pointerLockElement === this.canvas);
  }

  async play(touch: boolean): Promise<void> {
    if (this.defeat) return;
    this.audio.unlock();
    this.pausedFromTouch=touch;
    this.touchPlaying = touch;
    this.input.setMode(touch?'mobile':'desktop');
    if (!touch && document.pointerLockElement !== this.canvas) {
      await this.canvas.requestPointerLock();
    }
    this.syncInput();
    this.settings.close();
    document.querySelector<HTMLElement>('#status')!.textContent='';
  }

  private syncInput(): void {
    this.player.cancelPrimaryAction();
    this.input.reset();
    this.input.setPlaying(this.playing);
    document.body.classList.toggle('playing', this.playing);
    document.body.classList.toggle('touch-playing', this.touchPlaying);
  }

  private openSettings():void {
    if (this.defeat || this.settings.isOpen) return;
    this.poseTuning=false;
    this.vacuumPoseTuner?.hide();
    this.blasterPoseTuner?.hide();
    this.hammerPoseTuner?.hide();
    this.handPoseTuner?.hide();
    this.vacuumHandPoseTuner?.hide();
    this.handView?.setPreview(false);
    this.vacuumHandView?.setPreview(false);
    this.pausedFromTouch=this.touchPlaying;
    this.touchPlaying=false;
    if (document.pointerLockElement===this.canvas) document.exitPointerLock();
    this.syncInput();
    this.settings.open();
  }

  private openVacuumPoseTuning():void {
    if(!this.vacuumPoseTuner || this.defeat || this.settings.isOpen || this.poseTuning)return;
    this.poseTuning=true;
    this.vacuumPoseTuner.show();
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    this.syncInput();
  }

  private closeVacuumPoseTuning():void {
    if(!this.vacuumPoseTuner || !this.poseTuning)return;
    this.poseTuning=false;
    this.vacuumPoseTuner.hide();
    void this.play(false).catch(()=>{
      this.poseTuning=true;
      this.vacuumPoseTuner?.show();
      document.querySelector<HTMLElement>('#status')!.textContent=texts.pointerLockError;
    });
  }

  private openBlasterPoseTuning():void {
    if(!this.blasterPoseTuner || this.defeat || this.settings.isOpen || this.poseTuning)return;
    this.player.equipment.select('primary',false);
    this.input.setSelectedEquipment('primary');
    this.equipmentHud.update(this.player.equipment,this.workshop.canUseVacuum);
    this.poseTuning=true;
    this.blasterPoseTuner.show();
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    this.syncInput();
  }

  private closeBlasterPoseTuning():void {
    if(!this.blasterPoseTuner || !this.blasterPoseTuner.isOpen)return;
    this.poseTuning=false;
    this.blasterPoseTuner.hide();
    void this.play(false).catch(()=>{
      this.poseTuning=true;
      this.blasterPoseTuner?.show();
      document.querySelector<HTMLElement>('#status')!.textContent=texts.pointerLockError;
    });
  }

  private openHammerPoseTuning():void {
    if(!this.hammerPoseTuner || this.defeat || this.settings.isOpen || this.poseTuning)return;
    this.player.equipment.select('maintenance',false);
    this.input.setSelectedEquipment('maintenance');
    this.equipmentHud.update(this.player.equipment,this.workshop.canUseVacuum);
    this.poseTuning=true;
    this.hammerPoseTuner.show();
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    this.syncInput();
  }

  private closeHammerPoseTuning():void {
    if(!this.hammerPoseTuner || !this.hammerPoseTuner.isOpen)return;
    this.poseTuning=false;
    this.hammerPoseTuner.hide();
    void this.play(false).catch(()=>{
      this.poseTuning=true;
      this.hammerPoseTuner?.show();
      document.querySelector<HTMLElement>('#status')!.textContent=texts.pointerLockError;
    });
  }

  private openHandPoseTuning():void {
    if(!this.handPoseTuner || !this.handView || this.defeat || this.settings.isOpen || this.poseTuning)return;
    this.poseTuning=true;
    this.handPoseTuner.show();
    this.handView.setPreview(true);
    this.player.equipment.updateViews(0,this.engine.getAspectRatio(this.player.camera),false);
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    this.syncInput();
  }

  private closeHandPoseTuning():void {
    if(!this.handPoseTuner || !this.handPoseTuner.isOpen)return;
    this.poseTuning=false;
    this.handPoseTuner.hide();
    this.handView?.setPreview(false);
    void this.play(false).catch(()=>{
      this.poseTuning=true;
      this.handPoseTuner?.show();
      this.handView?.setPreview(true);
      document.querySelector<HTMLElement>('#status')!.textContent=texts.pointerLockError;
    });
  }

  private openVacuumHandPoseTuning():void {
    if(!this.vacuumHandPoseTuner || !this.vacuumHandView || this.defeat ||
      this.settings.isOpen || this.poseTuning || !this.workshop.canUseVacuum)return;
    this.player.equipment.select('cleanup',false);
    this.input.setSelectedEquipment('cleanup');
    this.equipmentHud.update(this.player.equipment,this.workshop.canUseVacuum);
    this.poseTuning=true;
    this.vacuumHandPoseTuner.show();
    this.vacuumHandView.setPreview(true);
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    this.syncInput();
  }

  private closeVacuumHandPoseTuning():void {
    if(!this.vacuumHandPoseTuner || !this.vacuumHandPoseTuner.isOpen)return;
    this.poseTuning=false;
    this.vacuumHandPoseTuner.hide();
    this.vacuumHandView?.setPreview(false);
    void this.play(false).catch(()=>{
      this.poseTuning=true;
      this.vacuumHandPoseTuner?.show();
      this.vacuumHandView?.setPreview(true);
      document.querySelector<HTMLElement>('#status')!.textContent=texts.pointerLockError;
    });
  }

  start(): void {
    this.engine.runRenderLoop(() => {
      const profiler=this.frameProfiler;
      profiler?.beginFrame();
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      let started=profiler?.stamp() ?? 0;
      this.environment.update(dt);
      if(profiler)profiler.add('world',profiler.stamp()-started);
      started=profiler?.stamp() ?? 0;
      this.handView?.update(dt);
      this.player.equipment.updateViews(dt,this.engine.getAspectRatio(this.player.camera),
        !this.workshop.carry.item);
      if(profiler)profiler.add('heldItem',profiler.stamp()-started);
      if (this.playing) {
        started=profiler?.stamp() ?? 0;
        this.time += dt;
        const look=this.input.consumeLook();
        if (look.x || look.y) this.player.look(look.x,look.y);
        if (this.input.consume('pause')) {
          this.openSettings();
          if(profiler)profiler.add('player',profiler.stamp()-started);
          started=profiler?.stamp() ?? 0;
          this.scene.render();
          if(profiler) { profiler.add('render',profiler.stamp()-started); profiler.endFrame(); }
          return;
        }
        this.consumeEquipmentSelection();
        if (this.input.consume('interact')) {
          const aim=this.getAimRay();
          const action=this.workshop.getInteractions(this.player.feet,aim,this.player.equipment.selectedSlot.item);
          if(this.workshop.tryInteract(this.player.feet,aim,this.player.equipment.selectedSlot.item) &&
            action.e && handPressActions.has(action.e) && this.handView) {
            this.player.cancelPrimaryAction();
            this.handView.press(action.ePosition,this.player.camera);
            this.player.equipment.updateViews(0,this.engine.getAspectRatio(this.player.camera),
              !this.workshop.carry.item);
          }
        }
        if (this.input.consume('purchase')) this.workshop.tryPurchase(this.player.feet,this.getAimRay());
        if (this.input.consume('alternate')) this.workshop.tryAlternate(this.player.feet,this.getAimRay());
        this.player.move(this.input.moveX,this.input.moveZ,dt,
          this.workshop.enemyBlockers(this.player.feet));
        if(profiler)profiler.add('player',profiler.stamp()-started);
        started=profiler?.stamp() ?? 0;
        this.heldItemMotion.update(dt,this.player.movementSpeedRatio);
        if(profiler)profiler.add('heldItem',profiler.stamp()-started);
        started=profiler?.stamp() ?? 0;
        this.projectiles.update(dt);
        if(profiler)profiler.add('projectiles',profiler.stamp()-started);
        started=profiler?.stamp() ?? 0;
        const used=this.player.updatePrimaryAction(this.input.primaryAction,
          !this.workshop.carry.item && !this.handView?.isShowing,this.time,dt,
          this.input.consumePrimaryPresses());
        if (used && this.player.equipment.selectedId==='primary') this.audio.play('shot');
        if(profiler)profiler.add('heldItem',profiler.stamp()-started);
        const playerHealth=this.player.health;
        const trackedBefore=profiler?.worldTrackedMs ?? 0;
        started=profiler?.stamp() ?? 0;
        this.workshop.update(dt,this.player,this.time);
        if(profiler)profiler.add('world',profiler.stamp()-started-(profiler.worldTrackedMs-trackedBefore));
        started=profiler?.stamp() ?? 0;
        if (this.player.health<playerHealth) this.audio.play('hurt');
        this.hud.update(this.player,this.workshop.core,this.profile,this.workshop.runProfile,this.workshop.waves,this.workshop.scenario);
        this.enforceEquipmentAvailability();
        this.equipmentHud.update(this.player.equipment,this.workshop.canUseVacuum);
        this.turretStatusHud.update();
        if (this.player.isDead) this.lose();
        if(profiler)profiler.add('ui',profiler.stamp()-started);
      } else {
        this.player.stopMovement();
        this.heldItemMotion.update(dt,0);
      }
      started=profiler?.stamp() ?? 0;
      const selectedItem=this.player.equipment.selectedSlot.item;
      this.vacuumHandView?.setHeld(this.playing && selectedItem instanceof Vacuum &&
        selectedItem.view.isSuctionActive && !this.handView?.isShowing);
      this.vacuumHandView?.update(dt);
      if(profiler)profiler.add('heldItem',profiler.stamp()-started);
      started=profiler?.stamp() ?? 0;
      const action=this.workshop.updateBuilding(this.playing ? dt : 0,this.player.feet,this.getAimRay(),
        this.player.equipment.selectedSlot.item);
      this.input.setSelectedEquipment(this.player.equipment.selectedId);
      this.input.setVacuumAvailable(this.workshop.canUseVacuum);
      this.hud.showDropHint(this.playing && this.input.mode==='desktop' && action.r==='drop');
      if (this.input.mode==='mobile' && this.playing) {
        const priced=(label:string|undefined,cost?:number,coins=this.workshop.runProfile.coins):string|undefined=>
          !label || cost===undefined ? label :
            `${label} · ${cost} ${texts.coinsShort}${coins<cost ? ` (${texts.notEnough})` : ''}`;
        const interact=action.e ? priced(texts.interactE[action.e],action.buyCost,this.workshop.optionalPurchaseCoins) :
          action.shopBlock ? texts.shopBlock[action.shopBlock] : undefined;
        this.input.setMobileActions(interact,action.q && priced(texts.interactQ[action.q],action.cost),
          action.r && priced(texts.interactR[action.r],action.upgradeCost,this.workshop.optionalPurchaseCoins),!!action.shopBlock);
      } else this.input.setMobileActions();
      this.worldLabels.update(this.player.feet,action);
      this.turretVisibilityHud?.update();
      this.zombieExperimentHud?.update(dt);
      if(profiler)profiler.add('ui',profiler.stamp()-started);
      started=profiler?.stamp() ?? 0;
      this.scene.render();
      if(profiler) { profiler.add('render',profiler.stamp()-started); profiler.endFrame(); }
    });
  }

  dispose(): void {
    this.events.abort();
    this.input.dispose();
    this.engine.stopRenderLoop();
    this.hud.dispose(); this.equipmentHud.dispose(); this.turretStatusHud.dispose();
    this.turretVisibilityHud?.dispose();
    this.frameProfiler?.dispose();
    this.zombieExperimentHud?.dispose();
    this.vacuumPoseTuner?.dispose();
    this.blasterPoseTuner?.dispose();
    this.hammerPoseTuner?.dispose();
    this.handPoseTuner?.dispose();
    this.vacuumHandPoseTuner?.dispose();
    this.worldLabels.dispose(); this.settings.dispose(); this.settingsButton.remove(); this.defeat?.dispose();
    this.player.equipment.dispose();
    this.handView?.dispose();
    this.vacuumHandView?.dispose();
    this.heldItemMotion.dispose();
    this.environment.dispose();
    this.workshop.dispose();
    this.importedTurret.dispose();
    this.importedZombie?.dispose();
    this.importedVacuum?.dispose();
    this.importedBlaster?.dispose();
    this.importedHammer?.dispose();
    this.importedHand?.dispose();
    this.importedVacuumHand?.dispose();
    this.engine.dispose();
  }

  private lose(): void {
    if (this.defeat) return;
    this.settings.close();
    this.poseTuning=false;
    this.vacuumPoseTuner?.hide();
    this.blasterPoseTuner?.hide();
    this.hammerPoseTuner?.hide();
    this.handPoseTuner?.hide();
    this.vacuumHandPoseTuner?.hide();
    this.handView?.setPreview(false);
    this.vacuumHandView?.setPreview(false);
    this.audio.play('lose');
    const completed=this.workshop.scenario.defeatCompletesLevel;
    if (completed) {
      this.profile.completeTutorial();
      this.saveProgress();
    }
    this.defeat=new LevelResultScreen(completed,()=>this.onResult(completed),this.onMenu);
    this.touchPlaying=false; this.syncInput();
    if (document.pointerLockElement===this.canvas) document.exitPointerLock();
  }

  private getAimRay(): Ray {
    this.player.camera.getViewMatrix(true);
    return this.player.camera.getForwardRay(undefined,undefined,this.player.camera.globalPosition);
  }

  private consumeEquipmentSelection():void {
    const commands:readonly [Parameters<InputController['consume']>[0],EquipmentSlotId][]=[
      ['selectPrimary','primary'],['selectMaintenance','maintenance'],['selectCleanup','cleanup']
    ];
    for (const [command,id] of commands) {
      if (!this.input.consume(command) || id==='cleanup' && !this.workshop.canUseVacuum) continue;
      this.player.selectEquipment(id,this.input.primaryAction);
    }
  }

  private enforceEquipmentAvailability():void {
    if(this.player.equipment.selectedId==='cleanup' && !this.workshop.canUseVacuum)
      this.player.selectEquipment('primary',this.input.primaryAction);
  }
}
