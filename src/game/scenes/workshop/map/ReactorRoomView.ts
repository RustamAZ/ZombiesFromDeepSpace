import { type AssetContainer, Color3, Light, MeshBuilder, PointLight, Scene, Vector3 } from '@babylonjs/core';
import { dockConfig as dock } from '../../../entities/deliveryDock/config';
import { graphicsSettings } from '../../../data/settings/GraphicsSettings';
import { reactorAirlockConfig } from '../../../entities/airlock/config';
import type { ReactorRoomLayout } from '../../../levels/layout/ReactorRoomLayout';
import { doorHeight, doorWidth } from '../../../levels/layout/workshopLayout';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import { registerMapSolid } from './registerMapSolid';
import { reactorFixtures as fixtures } from './config';
import { mountLocalizedSign } from '../../../shared/rendering/LocalizedSign';

export class ReactorRoomView {
  readonly passageTrack: Vector3;
  readonly passageDepth: number;
  constructor(private readonly scene: Scene, private readonly room: ReactorRoomLayout,
    private readonly grid: NavigationGrid, model: AssetContainer, private readonly delivery = false) {
    const root = model.meshes[0]; // glTF coordinate-system root; retain its rotation and scale.
    root.position.copyFrom(room.center);
    model.addAllToScene();
    for (const mesh of model.meshes) {
      mesh.isPickable = false;
      mesh.freezeWorldMatrix();
    }

    if (delivery) {
      model.meshes.find(m=>m.name==='Reactor-CargoBlank')!.setEnabled(false);
      this.transferColliders();
    }
    const passageFrame = model.meshes.find(mesh => mesh.name === 'Reactor-PassageFrame');
    if (!passageFrame) throw new Error('Missing reactor passage frame');
    this.passageDepth = passageFrame.getBoundingInfo().boundingBox.maximumWorld.z - room.at(0).z;
    this.horizontalCollider('deck', 0, true);
    this.horizontalCollider('vault', room.height + 2.64, false);
    const cornerOffset = room.radius / Math.cos(Math.PI / 8) - room.radius;
    const { column, clearance, shopPanel, airlockPanel } = fixtures;
    for (let sector = 0; sector < 8; sector++) {
      this.wallColliders(sector);
      // The posts face the centre along the bisectors of the octagon.
      this.fixture('column-' + sector, sector + 0.5, 0, column.width + 2 * clearance,
        room.height, column.depth + clearance, -cornerOffset);
    }
    for (const sector of [1, 3]) {
      const name = sector === 3 ? 'shop' : 'ammo';
      const display = fixtures.console;
      this.fixture(name + '-console', sector, display.across, display.width, display.height, display.depth);
      this.panel(name, sector, shopPanel);
    }
    this.panel('airlock', 7, airlockPanel);
    const header = model.transformNodes.find(node => node.name === 'Passage_HeaderAnchor_LP');
    if (!header) throw new Error('Missing reactor passage sign anchor');
    mountLocalizedSign(header, 'passage');
    const track = model.transformNodes.find(node => node.name === 'Passage_LeafTrack_LP');
    if (!track) throw new Error('Missing reactor passage track');
    this.passageTrack = track.computeWorldMatrix(true).getTranslation();
    this.light('amber', room.at(3, 2.85, room.height - 0.95), '#ff7116', 16, 2.2);
    this.light('blue', room.center.add(new Vector3(0, 2.9, 0)), '#25d9fa', 12, 1.5);
  }

  private panel(name: string, sector: number, panel: typeof fixtures.shopPanel | typeof fixtures.airlockPanel): void {
    const mesh = this.fixture(name + '-panel', sector, panel.across, panel.width + 2 * fixtures.clearance,
      panel.height, panel.depth + fixtures.clearance);
    // The padded collision volume must not intercept the interaction ray to the button.
    mesh.isPickable = false;
  }

  private fixture(name: string, sector: number, across: number, width: number, height: number, depth: number, inset = 0) {
    const mesh = MeshBuilder.CreateBox('reactor-' + name + '-collision', { width, height, depth }, this.scene);
    mesh.position.copyFrom(this.room.at(sector, inset + depth / 2, height / 2, across));
    mesh.rotation.y = sector * Math.PI / 4;
    mesh.isVisible = false;
    mesh.metadata = { placementBlocker: true };
    registerMapSolid(this.grid, mesh, width, height, depth);
    return mesh;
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

  private transferColliders() {
    // The collar and cabin share a flush deck. The inner gate controls access.
    const solid = (across:number, depth:number, y:number, w:number, d:number, h:number, floor=false) => {
      const mesh=MeshBuilder.CreateBox('courier-collision',{width:w,depth:d,height:h},this.scene);
      mesh.position.copyFrom(this.room.at(dock.sector,-depth,y,across));
      mesh.rotation.y=dock.sector*Math.PI/4;
      mesh.isVisible=false;
      registerMapSolid(this.grid,mesh,w,h,d,floor);
    };
    const length=dock.cabinEnd;
    solid(0,length/2,-.12,dock.width,length,.24,true);
    solid(0,length/2,dock.height+.25,dock.width,length,.5);
    for(const sign of [-1,1])solid(sign*(dock.width/2+.1),length/2,1.5,.2,length,3);
    solid(0,length+.1,1.5,dock.width,.2,3);
  }

  private wallColliders(sector: number): void {
    const { height, radius } = this.room;
    const half = radius * Math.tan(Math.PI / 8);
    const wall = (across: number, width: number, bottom: number, top: number) => {
      const depth = sector === 0 ? this.passageDepth : 0.7;
      const mesh = MeshBuilder.CreateBox('reactor-collision-wall-' + sector,
        { width, height: top - bottom, depth }, this.scene);
      mesh.position.copyFrom(this.room.at(sector, -depth / 2, (top + bottom) / 2, across));
      mesh.rotation.y = sector * Math.PI / 4;
      mesh.isVisible = false;
      registerMapSolid(this.grid, mesh, width, top - bottom, depth);
    };
    const opening = this.delivery && sector === dock.sector ? dock.width : sector === 0 ? doorWidth : sector === 7 ? reactorAirlockConfig.openingWidth : 0;
    if (!opening) {
      wall(0, 2 * half, 0, height); // Includes the invisible glass in both portholes.
      return;
    }
    const center = sector === 7 ? reactorAirlockConfig.across : 0;
    const left = center - opening / 2, right = center + opening / 2;
    wall((left - half) / 2, left + half, 0, height);
    wall((right + half) / 2, half - right, 0, height);
    wall(center, opening, sector === 7 ? reactorAirlockConfig.header : doorHeight, height);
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
