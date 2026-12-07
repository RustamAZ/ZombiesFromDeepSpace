import { type AssetContainer, Color3, DynamicTexture, Light, MeshBuilder, PointLight, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { graphicsSettings } from '../../../data/settings/GraphicsSettings';
import { trashAirlockConfig } from '../../../entities/airlock/config';
import type { ReactorRoomLayout } from '../../../levels/layout/ReactorRoomLayout';
import { doorHeight, doorWidth } from '../../../levels/layout/workshopLayout';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import { registerMapSolid } from './registerMapSolid';

export class ReactorRoomView {
  constructor(private readonly scene: Scene, private readonly room: ReactorRoomLayout,
    private readonly grid: NavigationGrid, model: AssetContainer) {
    const root = model.meshes[0]; // glTF coordinate-system root; retain its rotation and scale.
    root.position.copyFrom(room.center);
    model.addAllToScene();
    for (const mesh of model.meshes) {
      mesh.isPickable = false;
      mesh.freezeWorldMatrix();
    }

    this.horizontalCollider('deck', 0, true);
    this.horizontalCollider('vault', room.height + 2.64, false);
    for (let sector = 0; sector < 8; sector++) this.wallColliders(sector);
    // The display case and its console protrude into the room, to the side of the outlet.
    const consoleHeight = 3.2;
    const consoleBlock = MeshBuilder.CreateBox('reactor-shop-console-collision',
      { width: 3.84, height: consoleHeight, depth: 1.65 }, scene);
    consoleBlock.position.copyFrom(room.at(3, 0.825, consoleHeight / 2, -1.22));
    consoleBlock.rotation.y = 3 * Math.PI / 4;
    consoleBlock.isVisible = false;
    consoleBlock.metadata = { placementBlocker: true };
    registerMapSolid(grid, consoleBlock, 3.84, consoleHeight, 1.65);
    this.sign(0, 'ПЕРЕХОД');
    this.sign(1, 'БОЕПРИПАСЫ');
    this.sign(7, 'СБРОС МУСОРА');
    this.light('amber', room.at(3, 2.85, room.height - 0.95), '#ff7116', 16, 2.2);
    this.light('blue', room.center.add(new Vector3(0, 2.9, 0)), '#25d9fa', 12, 1.5);
  }

  private horizontalCollider(name: string, surfaceY: number, floor: boolean): void {
    const { center, radius } = this.room;
    const mesh = MeshBuilder.CreateCylinder('reactor-collision-' + name,
      { diameter: 2 * radius / Math.cos(Math.PI / 8), height: 0.4, tessellation: 8 }, this.scene);
    mesh.rotation.y = Math.PI / 8;
    mesh.position.set(center.x, surfaceY + (floor ? -0.2 : 0.2), center.z);
    mesh.isVisible = false;
    registerMapSolid(this.grid, mesh, radius * 2, 0.4, radius * 2, floor, true);
  }

  private wallColliders(sector: number): void {
    const { height, radius } = this.room;
    const half = radius * Math.tan(Math.PI / 8);
    const wall = (across: number, width: number, bottom: number, top: number) => {
      const depth = 0.7;
      const mesh = MeshBuilder.CreateBox('reactor-collision-wall-' + sector,
        { width, height: top - bottom, depth }, this.scene);
      mesh.position.copyFrom(this.room.at(sector, -depth / 2, (top + bottom) / 2, across));
      mesh.rotation.y = sector * Math.PI / 4;
      mesh.isVisible = false;
      registerMapSolid(this.grid, mesh, width, top - bottom, depth);
    };
    const opening = sector === 0 ? doorWidth : sector === 7 ? trashAirlockConfig.innerDoorWidth : 0;
    if (!opening) {
      wall(0, 2 * half, 0, height); // Includes the invisible glass in both portholes.
      return;
    }
    const wing = half - opening / 2;
    for (const side of [-1, 1]) wall(side * (opening + wing) / 2, wing, 0, height);
    wall(0, opening, doorHeight, height);
  }

  private sign(sector: number, text: string): void {
    const name = 'reactor-sign-' + sector;
    const texture = new DynamicTexture(name, {width: 512, height: 64}, this.scene, true);
    const ctx = texture.getContext();
    ctx.fillStyle = '#263545'; ctx.fillRect(0, 0, 512, 64);
    ctx.strokeStyle = '#ffa442'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, 504, 56);
    ctx.font = 'bold 32px sans-serif'; ctx.fillStyle = '#fff1d7';
    ctx.fillText(text, (512 - ctx.measureText(text).width) / 2, 44);
    texture.update();
    const material = new StandardMaterial(name, this.scene);
    material.disableLighting = true;
    material.emissiveTexture = texture;
    const sign = MeshBuilder.CreatePlane(name, { width: 3.2, height: 0.4 }, this.scene);
    sign.position.copyFrom(this.room.at(sector, 0.016, 3.55));
    sign.rotation.y = sector * Math.PI / 4;
    sign.material = material;
    sign.isPickable = false;
    sign.freezeWorldMatrix();
  }

  private light(name: string, position: Vector3, hex: string, range: number, intensity: number): void {
    const light = new PointLight('reactor-' + name + '-light', position, this.scene);
    light.diffuse = Color3.FromHexString(hex);
    light.specular = light.diffuse.scale(0.65);
    light.falloffType = Light.FALLOFF_STANDARD;
    light.range = range;
    light.intensity = intensity;
    light.onDisposeObservable.addOnce(graphicsSettings.subscribe(simplified => light.setEnabled(!simplified)));
  }
}
