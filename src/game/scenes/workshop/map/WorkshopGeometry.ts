import { type AssetContainer, Color3, Material, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { registerMapSolid } from './registerMapSolid';
import { ReactorRoomView } from './ReactorRoomView';
import { RoomLayout } from '../../../levels/layout/RoomLayout';
import { NavigationGrid } from '../../../systems/navigation/NavigationGrid';
import type { PlayerBlockers } from '../../../systems/movement/PlayerBlockers';
import { cellSpacing, doorHeight, doorWidth, halfRoom, type Room } from '../../../levels/layout/workshopLayout';
import type { LevelDefinition } from '../../../levels/LevelDefinition';
import { CleanupButton } from '../../../entities/cleanup/CleanupButton';
import { CleanupButtonVisual } from '../../../entities/cleanup/CleanupButtonVisual';
import { TrashAirlock } from '../../../entities/airlock/TrashAirlock';
import { TrashAirlockVisual } from '../../../entities/airlock/TrashAirlockVisual';
import { reactorAirlockConfig, trashAirlockConfig } from '../../../entities/airlock/config';
import { PassageDoorSkin } from '../../../entities/doors/PassageDoorSkin';
import { slidingDoorConfig } from '../../../entities/doors/config';
import { SlidingAirlockPanel } from '../../../entities/airlock/AirlockPanel';
import { ReactorAirlockPanel } from '../../../entities/airlock/ReactorAirlockPanel';
import { AirlockDoor } from '../../../entities/airlock/AirlockDoor';
import { WorkshopDoors } from './WorkshopDoors';
import { ClosedDoorOcclusion } from './ClosedDoorOcclusion';
import { PassageView } from './PassageView';
import { reactorFixtures } from './config';

const paint = {
  navy: '#223D4B', teal: '#278784', mint: '#9CDED0', white: '#F2ECCD',
  coral: '#EE6748', yellow: '#FFCB46', floor: '#647B81', grout: '#4B646A',
  glass: '#79D7D4'
} as const;
type Paint = keyof typeof paint;

export class WorkshopGeometry {
  private readonly materials = new Map<Paint, StandardMaterial>();
  private readonly trim: Mesh[] = [];
  private readonly passages: PassageView[] = [];
  private reactorView?: ReactorRoomView;
  readonly cleanupButtons: CleanupButton[] = [];
  readonly doorOcclusion: ClosedDoorOcclusion;
  readonly trashAirlock?: TrashAirlock;
  boardingDoorIndex?: number;
  private removeDeck?:()=>void;

  private get level(): LevelDefinition { return this.layout.level; }

  constructor(private readonly scene: Scene, private readonly layout: RoomLayout,
    private readonly grid: NavigationGrid, private readonly doors: WorkshopDoors, blockers: PlayerBlockers, reactorRoom?: AssetContainer,
    airlockModel?: AssetContainer, private readonly passageModel?: AssetContainer) {
    this.doorOcclusion = new ClosedDoorOcclusion(doors.items);
    layout.entries.forEach(([id, room], index) => {
      if (id === 'core' && layout.reactor) {
        if (!reactorRoom) throw new Error('Missing reactor room model');
        this.reactorView = new ReactorRoomView(scene, layout.reactor, grid, reactorRoom, !!this.level.campaign);
      } else if (!room.module) this.buildRoom(id, room, index + 1);
    });
    if (this.level.trashAirlock) this.trashAirlock = this.buildTrashAirlock(this.level.trashAirlock, blockers, airlockModel);
    for (const [a, b] of this.level.tunnels) this.buildTunnel(a, b);
    this.buildBoarding();
  }

  extendBoarding(id:string){
    // The existing collar already spans exactly the gap between modules.
    this.passages[this.passages.length - 1].destination = id;
    const oldDoor=this.doors.items[this.boardingDoorIndex!];
    oldDoor.accessLocked=oldDoor.damageLocked=false;
    this.removeDeck?.();
    const first=this.scene.meshes.length;
    const entry=this.layout.center(id);
    entry.z-=this.layout.radius(id);
    this.tunnelDoor(id,entry,new Vector3(0,0,1),1);
    this.buildBoarding();
    return first;
  }

  updateSignals(seconds: number, attack: boolean, locked?: string) {
    for (const passage of this.passages) passage.update(seconds, attack, locked);
  }

  disposePassages() {
    for (const passage of this.passages) passage.dispose();
  }

  private buildBoarding(){
    const port = this.layout.boarding;
    if (port) {
      this.boardingDoorIndex = this.doors.items.length;
      this.lineTunnel(port.roomId, undefined, port.origin, port.point(0, port.length), port.outward);
      const deck = port.point(0, port.length + port.cabinDepth/2);
      const floor=MeshBuilder.CreateBox('boarding-deck',{width:doorWidth,height:.4,depth:port.cabinDepth},this.scene);
      floor.position.set(deck.x,deck.y-.2,deck.z);
      floor.rotation.y=port.yaw;
      const unregister=registerMapSolid(this.grid,floor,doorWidth,.4,port.cabinDepth,true);
      this.removeDeck=()=>{unregister();floor.dispose();};
      floor.isVisible = false;
      floor.metadata = { placementBlocker: true };
    }
  }

  private box(color: Paint, x: number, y: number, z: number, width: number,
    height: number, depth: number, solid = false, tilt = 0, walkable = color === 'floor', yaw = 0, octagonal = false): Mesh {
    let material = this.materials.get(color);
    if (!material) {
      material = new StandardMaterial(color, this.scene);
      material.diffuseColor = Color3.FromHexString(paint[color]);
      material.specularColor = Color3.Black();
      if (color === 'glass') {
        material.alpha = 0;
        material.transparencyMode = Material.MATERIAL_ALPHABLEND;
        material.disableLighting = true;
        material.diffuseColor = Color3.Black();
        material.emissiveColor = Color3.FromHexString('#79D7D4');
        material.needDepthPrePass = true;
      }
      this.materials.set(color, material);
    }
    const mesh = octagonal ? MeshBuilder.CreateCylinder(color, { height, diameter: width / Math.cos(Math.PI / 8), tessellation: 8 }, this.scene)
      : MeshBuilder.CreateBox(color, { width, height, depth }, this.scene);
    mesh.position.set(x, y, z);
    mesh.rotation.x = tilt;
    mesh.rotation.y = octagonal ? Math.PI / 8 : yaw;
    mesh.material = material;
    mesh.isPickable = mesh.checkCollisions = solid;
    if (solid) {
      registerMapSolid(this.grid, mesh, width, height, depth, walkable, octagonal);
    } else {
      this.trim.push(mesh);
    }
    return mesh;
  }

  private mergeTrim(): void {
    for (const material of this.materials.values()) {
      const group = this.trim.filter(mesh => mesh.material === material);
      if (group.length) Mesh.MergeMeshes(group, true, true);
    }
    this.trim.length = 0;
  }

  private buildRoom(id: string, room: Room, number: number): void {
    const { rooms, tunnels } = this.level;
    const [cx, cz] = room.cell;
    const x = cx * cellSpacing, z = cz * cellSpacing, size = 2 * halfRoom;
    const neighbors = tunnels.flatMap(([a, b]) =>
      a === id ? [rooms[b].cell] : b === id ? [rooms[a].cell] : []);
    const octagonal = this.level.roomShape === 'octagon';
    const span = (offset: number) => octagonal ? 2 * Math.min(halfRoom, halfRoom * Math.SQRT2 - Math.abs(offset)) : size;
    this.box('floor', x, -0.2, z, size, 0.4, size, true, 0, true, 0, octagonal);
    // The inner room's vacuum owns each incoming corridor, including lateral approaches.
    const min = new Vector3(x - halfRoom, -10, z - halfRoom), max = new Vector3(x + halfRoom, 10, z + halfRoom);
    const approaches: { dx: number; dz: number; end: number }[] = [];
    for (const [outer, inner] of tunnels) {
      if (inner !== id) continue;
      const [ox, oz] = rooms[outer].cell;
      const length = Math.hypot(ox - cx, oz - cz), reach = cellSpacing - halfRoom / length;
      approaches.push({ dx: (ox - cx) / length, dz: (oz - cz) / length, end: reach * length });
      const endX = x + (ox - cx) * reach, endZ = z + (oz - cz) * reach;
      const pad = ox !== cx && oz !== cz ? doorWidth / 2 : 0;
      min.x = Math.min(min.x, endX - pad); max.x = Math.max(max.x, endX + pad);
      min.z = Math.min(min.z, endZ - pad); max.z = Math.max(max.z, endZ + pad);
    }
    const contains = octagonal ? (p: Vector3) => {
      const dx = p.x - x, dz = p.z - z;
      if (Math.max(Math.abs(dx), Math.abs(dz)) <= halfRoom && Math.abs(dx) + Math.abs(dz) <= halfRoom * Math.SQRT2) return true;
      return approaches.some(a => {
        const along = dx * a.dx + dz * a.dz;
        return along >= halfRoom - 0.2 && along <= a.end + 0.2 && Math.abs(dx * a.dz - dz * a.dx) <= doorWidth / 2 + 0.2;
      });
    } : undefined;
    if (!this.level.trashAirlock) this.cleanupButtons.push(new CleanupButton(id,
      new CleanupButtonVisual(this.scene, octagonal ? new Vector3(x - 6, 0, z - 1.5) : new Vector3(x + 5.6, 0, z + 4)),
      { min, max, contains }));
    this.box('teal', x, 5.45, z, size, 0.3, size, true, 0, false, 0, octagonal);
    for (let n = -6; n <= 6; n += 2) {
      this.box('grout', x + n, 0.003, z, 0.026, 0.006, span(n));
      this.box('grout', x, 0.003, z + n, span(n), 0.006, 0.026);
    }
    for (const n of [-5, 0, 5]) {
      this.box('navy', x, 5.16, z + n, span(n), 0.32, 0.45);
      this.box('white', x, 4.96, z + n, 4.6, 0.12, 0.32);
      for (const t of [-6, 6]) this.box(room.accent, x + t, 4.98, z + n, 1.65, 0.18, 0.48);
    }
    const sides = octagonal ? 8 : 4;
    for (let i = 0; i < sides; i++) {
      const yaw = i * 2 * Math.PI / sides, dx = Math.sin(yaw), dz = Math.cos(yaw);
      const port = this.layout.boarding;
      const open = neighbors.some(([nx, nz]) => nx === cx + Math.round(dx) && nz === cz + Math.round(dz)) ||
        (port?.roomId === id && dx*port.outward.x + dz*port.outward.z > .999);
      const airlockFace = !octagonal && this.level.trashAirlock?.roomId === id &&
        (this.level.trashAirlock.side === 'left' ? dx < -.5 : this.level.trashAirlock.side === 'right' && dx > .5);
      const sideWindow = !octagonal && !open && !airlockFace && Math.abs(dx) > 0.5 &&
        this.level.sideWindowRoomIds?.includes(id) === true;
      this.buildRoomFace(x + dx * halfRoom, z + dz * halfRoom, yaw,
        octagonal ? halfRoom * Math.tan(Math.PI / 8) : halfRoom, open || airlockFace, room.accent, sideWindow, airlockFace);
    }
    // A pixel room number on the north wall remains visible above crates and doors.
    const digits = ['010110010010111', '111001111100111', '111001111001111',
      '101101111001001', '111100111001111', '111100111101111', '111001010010010'];
    this.box('navy', x, 4.12, z + halfRoom - 0.24, 1.38, 1.58, 0.16);
    for (const [i, bit] of Array.from(digits[number - 1]).entries()) {
      if (bit === '1') this.box(room.accent, x + ((i % 3) - 1) * 0.22,
        4.12 + (2 - Math.floor(i / 3)) * 0.22, z + halfRoom - 0.36, 0.225, 0.225, 0.1);
    }
    this.mergeTrim();
  }

  private buildRoomFace(x: number, z: number, yaw: number, halfFace: number,
    open: boolean, accent: Paint, sideWindow = false, airlock = false): void {
    // t runs across the wall, inset points toward the interior on all four sides.
    const panel = (paint: Paint, t: number, y: number, inset: number,
      w: number, h: number, d: number, solid = false) =>
      this.box(paint, x + Math.cos(yaw) * t - Math.sin(yaw) * inset, y, z - Math.sin(yaw) * t - Math.cos(yaw) * inset,
        w, h, d, solid, 0, false, yaw);

    if (airlock) {
      const bottom = 1.15, top = 4.1;
      const levelAirlock = this.level.trashAirlock!;
      if (levelAirlock.side === 'reactor-bay') throw new Error('A reactor airlock needs the reactor room shell');
      const doorCenter = (levelAirlock.side === 'left' ? 1 : -1) * levelAirlock.offset;
      const doorHalf = trashAirlockConfig.innerDoorWidth / 2;
      const windowCenter = trashAirlockConfig.observationWindowOffset;
      const windowHalf = trashAirlockConfig.observationWindowWidth / 2;
      for (const [from, to] of [[-halfFace, doorCenter - doorHalf], [doorCenter + doorHalf, halfFace]] as const)
        panel('mint', (from + to) / 2, bottom / 2, 0, to - from, bottom, 0.4, true);
      panel('mint', 0, top + (5.4 - top) / 2, 0, halfFace * 2, 5.4 - top, 0.4, true);
      const segments = [[-halfFace, doorCenter - doorHalf], [doorCenter + doorHalf, windowCenter - windowHalf],
      [windowCenter + windowHalf, halfFace]] as const;
      for (const [from, to] of segments) if (to - from > 0.01)
        panel('mint', (from + to) / 2, (bottom + top) / 2, 0, to - from, top - bottom, 0.4, true);
      panel('mint', doorCenter, (doorHeight + top) / 2, 0, trashAirlockConfig.innerDoorWidth, top - doorHeight, 0.4, true);
      panel('glass', windowCenter, (bottom + top) / 2, 0, trashAirlockConfig.observationWindowWidth, top - bottom, 0.08, true);
      panel('navy', windowCenter, bottom - 0.02, 0.25, trashAirlockConfig.observationWindowWidth + 0.35, 0.25, 0.2);
      panel('navy', windowCenter, top + 0.02, 0.25, trashAirlockConfig.observationWindowWidth + 0.35, 0.25, 0.2);
      for (const t of [windowCenter - windowHalf, windowCenter + windowHalf])
        panel('navy', t, (bottom + top) / 2, 0.25, 0.22, top - bottom + 0.3, 0.2);
      panel('navy', doorCenter, doorHeight + 0.16, 0.18, trashAirlockConfig.innerDoorWidth + 0.55, 0.32, 0.4);
      return;
    }
    if (sideWindow) {
      const wallWidth = halfFace * 2, windowWidth = 7.4;
      const windowBottom = 1.2, windowTop = 4.15, windowHeight = windowTop - windowBottom;
      const columnWidth = (wallWidth - windowWidth) / 2;
      panel('mint', 0, windowBottom / 2, 0, wallWidth, windowBottom, 0.4, true);
      panel('mint', 0, windowTop + (5.4 - windowTop) / 2, 0, wallWidth, 5.4 - windowTop, 0.4, true);
      for (const side of [-1, 1])
        panel('mint', side * (windowWidth / 2 + columnWidth / 2), (windowBottom + windowTop) / 2, 0,
          columnWidth, windowHeight, 0.4, true);
      panel('glass', 0, (windowBottom + windowTop) / 2, 0, windowWidth, windowHeight, 0.08, true);
      panel('navy', 0, windowBottom - 0.02, 0.25, windowWidth + 0.65, 0.28, 0.2);
      panel('navy', 0, windowTop + 0.02, 0.25, windowWidth + 0.65, 0.28, 0.2);
      for (const t of [-windowWidth / 2, 0, windowWidth / 2])
        panel('navy', t, (windowBottom + windowTop) / 2, 0.25, 0.24, windowHeight + 0.35, 0.2);
      panel(accent, 0, windowBottom + 0.17, 0.38, windowWidth, 0.08, 0.08);
      return;
    }

    const wing = open ? halfFace - doorWidth / 2 : halfFace;
    for (const side of [-1, 1]) {
      const t = side * (halfFace - wing / 2);
      panel('mint', t, 2.7, 0, wing, 5.4, 0.4, true);
      panel('teal', t, 0.63, 0.22, wing, 1.26, 0.12);
      panel('white', t, 1.28, 0.25, wing, 0.12, 0.12);
      panel('teal', side * (0.85 * halfFace), 2.6, 0.23, 0.52, 5.2, 0.38);
      panel('navy', side * (0.85 * halfFace), 0.44, 0.28, 0.75, 0.88, 0.44);
      if (open && wing < 2.5) continue;
      const vent = side * halfFace * (4.45 / 8);
      panel('white', vent, 2.95, 0.2, 2.28, 1.45, 0.19);
      for (const rib of [-0.68, -0.23, 0.23, 0.68])
        panel('teal', vent + rib, 2.95, 0.33, 0.25, 1.04, 0.11);
    }
    if (!open) return;
    const lintel = 5.4 - doorHeight;
    panel('teal', 0, doorHeight + lintel / 2, 0, doorWidth, lintel, 0.4, true);
    panel('navy', 0, doorHeight + 0.16, 0.18, doorWidth + 0.64, 0.32, 0.4);
    panel(accent, 0, doorHeight + 0.16, 0.4, doorWidth, 0.14, 0.08);
    for (const side of [-1, 1]) {
      panel('navy', side * (doorWidth / 2 + 0.14), doorHeight / 2, 0.19, 0.28, doorHeight, 0.36);
      panel('yellow', side * (doorWidth / 2 + 0.14), doorHeight / 2, 0.39, 0.1, doorHeight, 0.08);
      for (let step = 1; step <= 4; step++)
        panel('yellow', side * (doorWidth / 2 - 0.14), 0.009, step * 1.35, 0.13, 0.012, 0.65);
    }
  }

  private buildTunnel(a: string, b: string): void {
    let start = this.layout.center(a), end = this.layout.center(b);
    if (end.z < start.z || (end.z === start.z && end.x < start.x)) {
      [a, b] = [b, a]; [start, end] = [end, start];
    }
    start.y+=this.level.rooms[a].module?.exitHeight ?? 0;
    const axis = end.subtract(start).normalize();
    start.addInPlace(axis.scale(this.layout.radius(a)));
    end.subtractInPlace(axis.scale(this.layout.radius(b)));
    this.lineTunnel(a, b, start, end, axis);
  }

  private lineTunnel(a: string, b: string | undefined, start: Vector3, end: Vector3, axis: Vector3): void {
    const sin = axis.x, cos = axis.z, yaw = Math.atan2(sin, cos);
    const x = (start.x+end.x)/2, z = (start.z+end.z)/2, length = Vector3.Distance(start, end);
    if (!this.passageModel) throw new Error('Missing passage model');
    const near = a === 'core' ? this.reactorView?.passageDepth ?? 0 : 0;
    const far = b === 'core' ? this.reactorView?.passageDepth ?? 0 : 0;
    const linerCenter = (near-far)/2, linerLength = length-near-far;
    // The reactor frame bounds include the sill beyond the ends of the jambs.
    const sill = reactorFixtures.passageSillOverhang;
    this.passages.push(new PassageView(this.scene, this.passageModel, new Vector3(x,start.y,z),
      yaw, length, Math.max(0, near-sill), Math.max(0, far-sill), b));
    const solid = (color: Paint, across: number, y: number, along: number, w: number, h: number, d: number) => {
      const body = this.box(color, x + sin * along + cos * across, y+start.y,
        z + cos * along - sin * across, w, h, d, true, 0, color === 'floor', yaw);
      body.isVisible = false;
    };
    solid('floor', 0, -0.2, 0, doorWidth, 0.4, length);
    solid('teal', 0, doorHeight + 0.15, linerCenter, doorWidth + 0.6, 0.3, linerLength);
    for (const side of [-1, 1]) {
      solid('navy', side * (doorWidth / 2 + 0.15), doorHeight / 2, linerCenter, 0.3, doorHeight, linerLength);
      const end = side * length / 2;
      const room = side === -1 ? a : b;
      if (room && (!this.level.singleTunnelDoor || side === -1)) {
        const position = new Vector3(x + sin * end, start.y, z + cos * end);
        this.tunnelDoor(room,position,axis,side);
      }
    }
  }

  private tunnelDoor(room:string,position:Vector3,axis:Vector3,side:number){
    const sin=axis.x,yaw=Math.atan2(sin,axis.z);
    const track = room === 'core' ? this.reactorView?.passageTrack : undefined;
    // VoxelModel centres its depth cells half a cell behind the grid origin.
    // Use the same installed track for picking, navigation and sliding.
    if (track) position.copyFrom(track).addInPlace(axis.scale(slidingDoorConfig.voxelSize / 2));
    const module=this.level.rooms[room].module;
    const skin = track || module ? new PassageDoorSkin(this.scene,side===1 && module?.inspectionWindow) : undefined;
    const slot = this.doors.add(position, yaw, skin);
    // North/south entrance walls are solid on both sides; lateral walls can contain windows.
    const halfWidth = Math.abs(sin) < 1e-8
      ? this.layout.radius(room) * (this.layout.octagonal(room) ? Math.tan(Math.PI/8) : 1)
      : doorWidth / 2;
    if (!skin?.inspectionWindow) this.doorOcclusion.add(slot, position, yaw, halfWidth);
  }

  private buildTrashAirlock(definition: NonNullable<LevelDefinition['trashAirlock']>, blockers: PlayerBlockers, model?: AssetContainer): TrashAirlock {
    const room = this.level.rooms[definition.roomId];
    if (!room) throw new Error(`Unknown trash airlock room: ${definition.roomId}`);
    const anchor = definition.side === 'reactor-bay' ? this.layout.reactor!.airlock : {
      position: this.layout.center(definition.roomId).addInPlaceFromFloats((definition.side === 'left' ? -1 : 1) * halfRoom, 0, definition.offset),
      yaw: definition.side === 'left' ? -Math.PI / 2 : Math.PI / 2
    };
    const { position: wallCenter, yaw } = anchor;
    const outward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), across = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    if (definition.side === 'reactor-bay') {
      if (!model) throw new Error('Missing reactor airlock model');
      const panel = new ReactorAirlockPanel(model, this.layout.reactor!.center);
      const center = wallCenter.add(across.scale(reactorAirlockConfig.across));
      this.reactorChamberColliders(center, outward, across, yaw);
      const door = new AirlockDoor(this.scene, center, yaw, reactorAirlockConfig.openingWidth, blockers,
        p => panel.setInnerProgress(p), panel.doorTarget, reactorAirlockConfig);
      return new TrashAirlock(door, new TrashAirlockVisual(this.scene, center, outward, across, panel,
        reactorAirlockConfig.width, reactorAirlockConfig.floor, panel.chamberTarget));
    }
    const chamberCenter = wallCenter.add(outward.scale(trashAirlockConfig.chamberLength / 2));
    const floor = this.box('floor', chamberCenter.x, -0.2, chamberCenter.z,
      trashAirlockConfig.chamberWidth, 0.4, trashAirlockConfig.chamberLength, true, 0, true, yaw);
    floor.metadata = { ...floor.metadata, placementBlocker: true };
    this.box('teal', chamberCenter.x, 5.45, chamberCenter.z,
      trashAirlockConfig.chamberWidth, 0.3, trashAirlockConfig.chamberLength, true, 0, false, yaw);
    for (const edge of [-1, 1]) {
      const p = chamberCenter.add(across.scale(edge * trashAirlockConfig.chamberWidth / 2));
      this.box('mint', p.x, 2.7, p.z, 0.35, 5.4, trashAirlockConfig.chamberLength, true, 0, false, yaw);
    }
    const outer = wallCenter.add(outward.scale(trashAirlockConfig.chamberLength));
    const wing = (trashAirlockConfig.chamberWidth - trashAirlockConfig.innerDoorWidth) / 2;
    for (const edge of [-1, 1]) {
      const p = outer.add(across.scale(edge * (trashAirlockConfig.innerDoorWidth / 2 + wing / 2)));
      this.box('mint', p.x, 2.7, p.z, wing, 5.4, 0.35, true, 0, false, yaw);
    }
    this.box('teal', outer.x, 4.2, outer.z, trashAirlockConfig.innerDoorWidth, 2.4, 0.35, true, 0, false, yaw);
    // The visible outer leaves animate, while this transparent closed-door collision keeps space inaccessible.
    this.box('glass', outer.x, 1.5, outer.z, trashAirlockConfig.innerDoorWidth, 3, 0.18, true, 0, false, yaw);
    const innerDoor = new AirlockDoor(this.scene, wallCenter.clone(), yaw, trashAirlockConfig.innerDoorWidth, blockers);
    this.mergeTrim();
    return new TrashAirlock(innerDoor,
      new TrashAirlockVisual(this.scene, wallCenter, outward, across,
        new SlidingAirlockPanel(this.scene, wallCenter, outward, across, yaw)));
  }

  private reactorChamberColliders(center:Vector3,outward:Vector3,across:Vector3,yaw:number):void {
    const {width,height,floor}=reactorAirlockConfig, depth=trashAirlockConfig.chamberLength;
    const solid=(x:number,z:number,y:number,w:number,h:number,d:number,walkable=false,tilt=0)=>{
      const pos=center.add(outward.scale(z)).addInPlace(across.scale(x));
      const mesh=this.box('navy',pos.x,y,pos.z,w,h,d,true,tilt,walkable,yaw);
      mesh.isVisible=false;
      mesh.metadata={placementBlocker:true};
    };
    solid(0,depth/2,floor-.10,width,.20,depth,true);
    // Approach the raised sill from the deck with the character controller.
    const run=.84, tilt=-Math.atan2(floor,run);
    solid(0,-run/2,floor/2-.05,width,.10,Math.hypot(run,floor),true,tilt);
    solid(0,depth/2,floor+height+.10,width,.20,depth);
    for(const sign of [-1,1]) solid(sign*(width/2+.10),depth/2,floor+height/2,.20,height,depth);
    solid(0,depth+.10,floor+height/2,width,height,.20);
  }
}
