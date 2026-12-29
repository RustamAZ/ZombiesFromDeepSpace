import { renderingConfig } from './renderingConfig';
import { enemyKinds } from '../../systems/contracts/config';
import { FlyZombieAsset } from '../../entities/enemies/FlyZombie/view/FlyZombieVisual';
import { LoadAssetContainerAsync, type AssetContainer, type Scene } from '@babylonjs/core';
import type { LevelDefinition } from '../../levels/LevelDefinition';
import { ModelAsset } from '../../shared/models/ModelAsset';
import { interactionHandConfig, vacuumButtonHandConfig } from '../../entities/player/interactionHand/config';
import { vacuumVisualConfig } from '../../entities/weapons/variants/vacuum/config';
import { blasterVisualConfig } from '../../entities/weapons/variants/cubeBlaster/view/visualConfig';
import { hammerVisualConfig } from '../../entities/weapons/variants/hammer/view/visualConfig';
import { ImportedTurretAsset } from '../../entities/turrets/variants/cubeTurret/view/ImportedTurretAsset';
import { ImportedZombieAsset } from '../../entities/enemies/Zombie/view/ImportedZombieAsset';

async function loadRoom(file: string, scene: Scene): Promise<AssetContainer> {
  const asset = await LoadAssetContainerAsync(import.meta.env.BASE_URL+'assets/models/'+file, scene);
  // Keep the deck and wall bakes legible at grazing angles. Small lookup maps
  // and effects do not need extra texture samples.
  const anisotropy = Math.min(renderingConfig.anisotropy, scene.getEngine().getCaps().maxAnisotropy || 1);
  for (const texture of asset.textures) {
    if (texture.getSize().width >= renderingConfig.anisotropyMinWidth) texture.anisotropicFilteringLevel = anisotropy;
  }
  return asset;
}

export class WorkshopAssets {
  private constructor(readonly turret: ImportedTurretAsset, readonly turretKit: AssetContainer, readonly zombie?: ImportedZombieAsset,
    readonly flyZombie?: FlyZombieAsset,
    readonly chefZombie?: ImportedZombieAsset, readonly tankZombie?: ImportedZombieAsset,
    readonly vacuum?: ModelAsset, readonly blaster?: ModelAsset, readonly hammer?: ModelAsset,
    readonly hand?: ModelAsset, readonly vacuumHand?: ModelAsset, readonly reactorRoom?: AssetContainer,
    readonly reactorCore?: AssetContainer, readonly turretShop?: AssetContainer, readonly ammoShop?: AssetContainer, readonly ammoCrate?: AssetContainer,
    readonly trashAirlock?: AssetContainer, readonly boardingShip?: AssetContainer, readonly roomModels = new Map<string,AssetContainer>(),
    readonly navigation?:AssetContainer, readonly delivery?:AssetContainer, readonly infoTerminal?:AssetContainer,
    readonly passage?:AssetContainer) { }

  static async load(scene: Scene, level: LevelDefinition): Promise<WorkshopAssets> {
    const roomModels = new Map<string,AssetContainer>();
    const enemies = new Set(level.campaign || level.sandbox ? enemyKinds : level.waves.flatMap(wave => wave.enemyPattern?.length
      ? wave.enemyPattern : [level.waveEnemy ?? 'Zombie']));
    const models = new Set(Object.values(level.rooms).flatMap(room=>room.module ? [room.module.model] : []));
    const assets = await Promise.all([
      ImportedTurretAsset.load(scene),
      LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/turret-kit-mk1.glb`, scene),
      enemies.has('Zombie') || level.zombieMannequins?.length
        ? ImportedZombieAsset.load(scene, new URLSearchParams(location.search).get('zombie') === 'v1' ? 'v1' : 'v2')
        : undefined,
      enemies.has('FlyZombie') ? FlyZombieAsset.load(scene) : undefined,
      enemies.has('ChefZombie') ? ImportedZombieAsset.load(scene,'chef') : undefined,
      enemies.has('TankZombie') ? ImportedZombieAsset.load(scene,'tank') : undefined,
      ModelAsset.load(scene, vacuumVisualConfig.assetUrl, 'vacuum'),
      ModelAsset.load(scene, blasterVisualConfig.assetUrl, 'blaster'),
      ModelAsset.load(scene, hammerVisualConfig.assetUrl, 'hammer'),
      ModelAsset.load(scene, interactionHandConfig.assetUrl, 'interaction-hand'),
      ModelAsset.load(scene, vacuumButtonHandConfig.assetUrl, 'interaction-hand'),
      level.rooms.core.reactorCeiling
        ? loadRoom('reactor-room.glb?v=portholes2', scene)
        : undefined,
      level.rooms.core.reactorCeiling
        ? LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/reactor-core.glb`, scene)
        : undefined,
      level.rooms.core.reactorCeiling
        ? LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/turret-shop.glb`, scene)
        : undefined,
      level.rooms.core.reactorCeiling
        ? LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/ammo-shop.glb`, scene)
        : undefined,
      level.ammoDepotPosition || level.rooms.core.reactorCeiling
        ? LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/ammo-crate.glb`, scene)
        : undefined,
      level.trashAirlock?.side === 'reactor-bay'
        ? LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/trash-airlock.glb`, scene)
        : undefined,
      level.waveBoarding
        ? LoadAssetContainerAsync(`${import.meta.env.BASE_URL}assets/models/boarding-ship.glb`, scene)
        : undefined,
      Promise.all([...models].map(async file=>roomModels.set(file,await loadRoom(file,scene)))).then(()=>roomModels),
      level.rooms.core.reactorCeiling ? loadRoom('navigation.glb?v=header1',scene) : undefined,
      level.campaign ? loadRoom('delivery.glb',scene) : undefined,
      level.campaign ? loadRoom('info-terminal.glb',scene) : undefined,
      level.tunnels.length || level.waveBoarding ? loadRoom('passage.glb',scene) : undefined
    ] as const);
    return new WorkshopAssets(...assets);
  }

  private disposed=false;
  async prepareRoom(scene:Scene,file:string){
    if(this.roomModels.has(file))return;
    const asset=await loadRoom(file,scene);
    if(this.disposed || scene.isDisposed)asset.dispose();
    else this.roomModels.set(file,asset);
  }

  dispose(): void {
    this.disposed=true;
    for (const model of this.roomModels.values()) model.dispose();
    this.turret.dispose();
    this.boardingShip?.dispose();
    this.zombie?.dispose();
    this.flyZombie?.dispose();
    this.chefZombie?.dispose();
    this.tankZombie?.dispose();
    this.reactorRoom?.dispose();
    this.reactorCore?.dispose();
    this.navigation?.dispose();
    this.delivery?.dispose();
    this.infoTerminal?.dispose();
    this.passage?.dispose();
    this.turretShop?.dispose();
    this.ammoShop?.dispose();
    this.ammoCrate?.dispose();
    this.trashAirlock?.dispose();
    this.turretKit.dispose();
    for (const model of [this.vacuum, this.blaster, this.hammer, this.hand, this.vacuumHand]) model?.dispose();
  }
}
