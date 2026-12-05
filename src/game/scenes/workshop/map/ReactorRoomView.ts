import { Color3, Constants, DynamicTexture, Light, Mesh, MeshBuilder, PointLight, Scene, StandardMaterial, Texture, Vector3, VertexBuffer } from '@babylonjs/core';
import { trashAirlockConfig } from '../../../entities/airlock/config';
import { doorHeight, doorWidth } from '../../../levels/layout/workshopLayout';
import type { ReactorRoomLayout } from '../../../levels/layout/ReactorRoomLayout';
import { SceneGlow } from '../../../shared/rendering/SceneGlow';
import { graphicsSettings } from '../../../data/settings/GraphicsSettings';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import { registerMapSolid } from './registerMapSolid';
import { createHullPlateTexture } from './createHullPlateTexture';

const palette = {
  deck: '#526574', bulkhead: '#2b5968', overhead: '#514e55', armor: '#31616b',
  inset: '#1d3b47', frame: '#30393e', seam: '#101e29',
  spar: '#a09486', steel: '#94a2a5', brass: '#e99b28', amber: '#ff7116', warmLens: '#ffba60', ice: '#25d9fa'
} as const;
type Finish = keyof typeof palette;

export class ReactorRoomView {
  private readonly materials = new Map<Finish, StandardMaterial>();
  private readonly trim = new Map<Finish, Mesh[]>();
  private readonly plateTexture: DynamicTexture;
  private readonly falloff: DynamicTexture;
  private readonly warmSpill: StandardMaterial;
  private readonly spillPlanes: Mesh[] = [];

  constructor(private readonly scene: Scene, private readonly room: ReactorRoomLayout, private readonly grid: NavigationGrid) {
    this.plateTexture = createHullPlateTexture(scene);
    this.falloff = this.createFalloff();
    this.warmSpill = this.haloMaterial('amber');
    this.deck();
    for (let sector = 0; sector < 8; ++sector) this.sector(sector);
    const spill = Mesh.MergeMeshes(this.spillPlanes, true, true)!;
    spill.name = 'reactor-lamp-spill';
    spill.isPickable = false;
    spill.freezeWorldMatrix();
    this.spillPlanes.length = 0;
    this.sign(0, 'ПЕРЕХОД', 'amber');
    this.sign(1, 'БОЕПРИПАСЫ', 'amber');
    this.sign(3, 'МАГАЗИН ТУРЕЛЕЙ', 'amber');
    this.sign(5, 'БОРТОВОЙ КОМПЬЮТЕР', 'ice');
    this.sign(7, 'СБРОС МУСОРА', 'amber');
    this.light('reactor-amber-light', this.room.at(3, 2.85, this.room.height - 0.95), 'amber', 16, 2.2);
    const plasma = this.room.center.add(new Vector3(0, 2.9, 0));
    this.light('reactor-blue-light', plasma, 'ice', 12, 1.5);
    const halo = MeshBuilder.CreatePlane('reactor-blue-halo', { size: 4.6 }, this.scene);
    halo.position.copyFrom(plasma);
    halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
    halo.material = this.haloMaterial('ice');
    halo.isPickable = false;
    for (const [finish, meshes] of this.trim) {
      const batch = Mesh.MergeMeshes(meshes, true, true);
      if (!batch) continue;
      batch.name = 'reactor-trim-' + finish;
      batch.isPickable = false;
      batch.freezeWorldMatrix();
      if (finish === 'amber' || finish === 'warmLens') SceneGlow.forScene(scene).addFixture(batch);
    }
    this.trim.clear();
  }

  private material(finish: Finish): StandardMaterial {
    let material = this.materials.get(finish);
    if (material) return material;
    material = new StandardMaterial('reactor-room-' + finish, this.scene);
    material.diffuseColor = Color3.FromHexString(palette[finish]);
    material.specularColor = new Color3(0.14, 0.19, 0.21);
    material.specularPower = 36;
    if (finish === 'bulkhead' || finish === 'overhead') material.diffuseTexture = this.plateTexture;
    if (finish === 'bulkhead') {
      material.specularColor = new Color3(0.06, 0.07, 0.08);
      material.emissiveColor = Color3.FromHexString('#030b0e');
    }
    if (finish === 'amber' || finish === 'warmLens' || finish === 'ice') {
      material.disableLighting = true;
      material.emissiveColor = material.diffuseColor.scale(1.15);
    }
    this.materials.set(finish, material);
    return material;
  }

  private panel(sector: number, finish: Finish, across: number, y: number, inset: number,
    width: number, height: number, depth: number, solid = false, pitch = 0): Mesh {
    const mesh = MeshBuilder.CreateBox('reactor-' + finish, { width, height, depth }, this.scene);
    mesh.position.copyFrom(this.room.at(sector, inset, y, across));
    mesh.rotation.set(pitch, sector * Math.PI / 4, 0);
    mesh.material = this.material(finish);
    if (finish === 'bulkhead') {
      // Align the enamel plates across separate wall meshes, including the pieces around openings.
      const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
      const uv: number[] = [];
      for (let i = 0; i < positions.length; i += 3)
        uv.push((across + positions[i]) / 4, (y + positions[i + 1]) / 3);
      mesh.setVerticesData(VertexBuffer.UVKind, uv);
    }
    mesh.isPickable = false;
    if (solid) registerMapSolid(this.grid, mesh, width, height, depth);
    else {
      let pieces = this.trim.get(finish);
      if (!pieces) this.trim.set(finish, pieces = []);
      pieces.push(mesh);
    }
    return mesh;
  }

  private deck(): void {
    const { center, radius, height } = this.room;
    const diameter = 2 * radius / Math.cos(Math.PI / 8);
    for (const ceiling of [false, true]) {
      const mesh = MeshBuilder.CreateCylinder(ceiling ? 'reactor-ceiling' : 'reactor-deck',
        { diameter, height: 0.4, tessellation: 8 }, this.scene);
      mesh.position.set(center.x, ceiling ? height + 0.2 : -0.2, center.z);
      mesh.rotation.y = Math.PI / 8;
      mesh.material = this.material(ceiling ? 'overhead' : 'deck');
      if (ceiling) {
        const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
        const uv: number[] = [];
        for (let i = 0; i < positions.length; i += 3) uv.push(positions[i] / 4, positions[i + 2] / 3);
        mesh.setVerticesData(VertexBuffer.UVKind, uv);
      }
      registerMapSolid(this.grid, mesh, radius * 2, 0.4, radius * 2, !ceiling, true);
    }
    const tile = new DynamicTexture('reactor-deck-plates', 256, this.scene, true);
    const ctx = tile.getContext();
    ctx.fillStyle = '#edf2f4'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#74848b'; ctx.lineWidth = 3; ctx.strokeRect(1, 1, 254, 254);
    ctx.strokeStyle = '#f8fafb'; ctx.lineWidth = 2; ctx.strokeRect(4, 4, 248, 248);
    for (const x of [11, 245]) for (const y of [11, 245]) {
      ctx.fillStyle = '#9ca8ad'; ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    tile.uScale = tile.vScale = 12;
    tile.wAng = -Math.PI / 8;
    tile.wrapU = tile.wrapV = Texture.WRAP_ADDRESSMODE;
    tile.update();
    this.material('deck').diffuseTexture = tile;
  }

  private sector(index: number): void {
    const { radius, height } = this.room;
    const half = radius * Math.tan(Math.PI / 8);
    const window = index === 2 || index === 6;
    const opening = window ? 7.5 : index === 0 ? doorWidth : index === 7 ? trashAirlockConfig.innerDoorWidth : 0;
    const bottom = window ? 1.1 : 0, top = window ? 4.5 : doorHeight;
    if (opening) {
      for (const side of [-1, 1])
        this.panel(index, 'bulkhead', side * (half + opening / 2) / 2, height / 2, 0,
          half - opening / 2, height, 0.45, true);
      this.panel(index, 'bulkhead', 0, (height + top) / 2, 0, opening, height - top, 0.45, true);
      if (window) {
        this.panel(index, 'bulkhead', 0, bottom / 2, 0, opening, bottom, 0.45, true);
        // Invisible collision pane keeps the panorama unobstructed.
        this.panel(index, 'inset', 0, (bottom + top) / 2, 0, opening, top - bottom, 0.10, true).isVisible = false;
      }
      for (const side of [-1, 1]) {
        this.panel(index, 'frame', side * (opening / 2 + 0.17), (bottom + top) / 2, 0.27, 0.34, top - bottom + 0.4, 0.62);
        this.panel(index, window ? 'ice' : 'brass', side * (opening / 2 + 0.11), (bottom + top) / 2, 0.6, 0.09, top - bottom, 0.05);
      }
      this.panel(index, 'frame', 0, top + 0.18, 0.27, opening + 0.9, 0.4, 0.64);
      if (window) {
        this.panel(index, 'frame', 0, bottom - 0.14, 0.35, opening + 0.9, 0.32, 0.85);
        this.panel(index, 'ice', 0, bottom - 0.05, 0.8, opening - 0.5, 0.06, 0.08);
        for (const side of [-1, 1]) for (const upper of [-1, 1]) {
          const brace = this.panel(index, 'steel', side * (opening / 2 - 0.18), upper > 0 ? top - 0.14 : bottom + 0.14,
            0.39, 0.31, 0.96, 0.35);
          brace.rotation.z = -side * upper * Math.PI / 4;
        }
      }
    } else {
      this.panel(index, 'bulkhead', 0, height / 2, 0, 2 * half, height, 0.45, true);
    }
    const sillGap = window ? 0 : opening / 2;
    for (const side of [-1, 1]) {
      this.panel(index, 'steel', side * (half + sillGap) / 2, 0.46, 0.25, half - sillGap - 0.08, 0.72, 0.08);
    }
    // Break the broad bulkhead into inset panels and a protected cable run at deck level.
    for (const side of [-1,1]) {
      this.panel(index, 'frame', side * (half - 1.09), 0.47, 0.27, 1.58, 0.93, 0.23);
      this.panel(index, 'brass', side * (half - 1.09), 0.76, 0.43, 0.54, 0.08, 0.12);
      this.panel(index, 'inset', side * (half - 1.18), 4.76, 0.26, 1.62, 0.49, 0.12);
      for (let i = -2; i <= 2; ++i)
        this.panel(index, 'steel', side * (half - 1.18) + i * 0.22, 4.76, 0.335, 0.07, 0.28, 0.06);
    }
    // Wall cassettes with a common sill and cornice. Services can be swapped within the recess.
    if (index === 1 || index === 3 || index === 5 || index === 4) {
      this.panel(index, 'frame', 0, 1.83, 0.27, 6.8, 3.65, 0.18);
      this.panel(index, 'inset', 0, 1.72, 0.42, 6.18, 3.12, 0.12);
      this.panel(index, 'steel', 0, 0.26, 0.48, 6.4, 0.25, 0.31);
      if (index === 1 || index === 3) {
        this.panel(index, 'armor', 0, 2.84, 0.69, 3.8, 0.35, 0.8);
        this.panel(index, 'ice', 0, 2.69, 1.07, 3.1, 0.07, 0.05);
      }
      for (const side of [-1, 1]) {
        this.panel(index, 'steel', side * 3.13, 1.65, 0.48, 0.18, 3.05, 0.16);
        for (let i = 0; i < 4; ++i)
          this.panel(index, 'armor', side * 2.43, 0.67 + 0.27 * i, 0.54, 0.7, 0.09, 0.08);
      }
      if (index === 5) {
        this.panel(index, 'seam', 0, 1.82, 0.53, 3.4, 1.62, 0.12);
        this.panel(index, 'ice', 0, 1.01, 0.62, 2.7, 0.035, 0.04);
        const mount = this.panel(index, 'frame', 0, 0.08, 1.05, 4.3, 0.16, 1.72, true);
        mount.metadata = { placementBlocker: true };
      }
    }
    const inset = radius - 5.8;
    const segment = 2 * 5.8 * Math.tan(Math.PI / 8) / 5;
    for (let i = -2; i <= 2; ++i)
      this.panel(index, 'brass', i * segment, 0.012, inset, segment - 0.13, 0.018, 0.18);
    this.panel(index, 'frame', 0, height - 0.8, 0.38, half * 2 + 0.25, 1.05, 1.05);
    this.panel(index, 'steel', 0, height - 1.28, 0.73, half * 2 - 0.18, 0.12, 0.46);
    this.panel(index, 'spar', half - 0.26, height * 0.43, 0.3, 0.76, height * 0.86, 0.76);
    this.panel(index, 'steel', half - 0.26, height * 0.43, 0.73, 0.27, height * 0.72, 0.14);
    this.panel(index, 'amber', half - 0.26, 2.83, 0.825, 0.13, 0.72, 0.08);
    this.spill(index, this.room.at(index, 0.803, 2.83, half - 0.26), 1.35, 2.4);
    // Radial overhead trusses lead back to the reactor coupling.
    this.panel(index, 'spar', 0, height - 0.28, radius * 0.48, 1.02, 0.45, radius - 2);
    this.panel(index, 'steel', 0, height - 0.59, 2.85, 1.55, 0.3, 2.45);
    this.panel(index, window ? 'ice' : 'amber', 0, height - 0.78, 2.85, 1.1, 0.12, 1.88);
    if (!window) {
      for (const inset of [2.42, 3.28])
        this.panel(index, 'warmLens', 0, height - 0.85, inset, 0.87, 0.04, 0.72);
      this.spill(index, this.room.at(index, 2.85, height - 0.015), 5.4, 5.6, -Math.PI / 2);
    }
    for (const side of [-1, 1]) this.panel(index, 'steel', side * 0.66, height - 0.67, 2.85, 0.12, 0.12, 2.32);
  }

  private sign(sector: number, label: string, accent: 'ice' | 'amber'): void {
    const board = this.panel(sector, 'seam', 0, 3.89, 0.52, 5.6, 0.87, 0.32);
    const texture = new DynamicTexture('sector-sign-' + sector, {width: 768, height: 128}, this.scene, true);
    const ctx = texture.getContext();
    ctx.fillStyle = '#101e29'; ctx.fillRect(0, 0, 768, 128);
    ctx.strokeStyle = palette[accent]; ctx.lineWidth = 6; ctx.strokeRect(7, 8, 754, 112);
    ctx.fillStyle = '#f2f5eb'; ctx.font = 'bold 49px sans-serif';
    ctx.fillText(label, (768 - ctx.measureText(label).width) / 2, 81);
    texture.update();
    const material = new StandardMaterial('reactor-sign-' + sector, this.scene);
    material.diffuseColor = Color3.Black(); material.specularColor = Color3.Black();
    material.emissiveTexture = texture; material.diffuseTexture = texture; material.disableLighting = true;
    const face = MeshBuilder.CreatePlane('reactor-sign-' + sector, { width: 5.48, height: 0.82 }, this.scene);
    face.position.copyFrom(this.room.at(sector, 0.69, board.position.y)); face.rotation.y = sector * Math.PI / 4;
    face.material = material; face.isPickable = false;
  }

  private light(name: string, position: Vector3, finish: 'ice' | 'amber', range: number, intensity: number): void {
    const light = new PointLight(name, position, this.scene);
    light.diffuse = Color3.FromHexString(palette[finish]); light.specular = light.diffuse.scale(0.65);
    light.falloffType = Light.FALLOFF_STANDARD; light.range = range; light.intensity = intensity;
    light.onDisposeObservable.addOnce(graphicsSettings.subscribe(simplified => light.setEnabled(!simplified)));
  }

  private createFalloff(): DynamicTexture {
    const falloff = new DynamicTexture('reactor-light-falloff', 128, this.scene, false);
    const ctx = falloff.getContext() as CanvasRenderingContext2D;
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,0.52)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.27)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
    falloff.hasAlpha = true; falloff.update();
    return falloff;
  }

  private haloMaterial(finish: 'amber' | 'ice'): StandardMaterial {
    const glow = new StandardMaterial('reactor-' + finish + '-halo', this.scene);
    glow.disableLighting = true; glow.emissiveColor = Color3.FromHexString(palette[finish]);
    glow.diffuseTexture = this.falloff;
    glow.alpha = finish === 'ice' ? 0.47 : 1;
    glow.useAlphaFromDiffuseTexture = true; glow.alphaMode = Constants.ALPHA_ADD;
    glow.disableDepthWrite = true;
    return glow;
  }

  private spill(sector: number, position: Vector3, width: number, height: number, pitch = 0): void {
    const plane = MeshBuilder.CreatePlane('lamp-spill', { width, height }, this.scene);
    plane.position.copyFrom(position);
    plane.rotation.set(pitch, sector * Math.PI / 4, 0);
    plane.material = this.warmSpill;
    this.spillPlanes.push(plane);
  }
}
