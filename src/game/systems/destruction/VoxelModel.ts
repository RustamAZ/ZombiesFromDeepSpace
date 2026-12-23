import { ModelDebris } from './ModelDebris';
import { faceOffsets, voxelGridKey } from './voxelGrid';
import { assignLayerDepths } from './voxelDepths';
import { type AbstractMesh, Color3, Color4, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { SolidParticleSystem } from '@babylonjs/core/Particles/solidParticleSystem';
import type { SolidParticle } from '@babylonjs/core/Particles/solidParticle';
import { VoxelDebrisController } from './VoxelDebrisController';
import { DebrisCubeBatch } from './DebrisCubeBatch';
import { findUnsupportedGroups, fractureConnectedGroup } from './VoxelStructure';
import { createVoxelSolidBody } from './VoxelSolidBody';
import { buildPosedVoxelFragment, buildRigidVoxelFragment } from './RigidVoxelFragment';
import { shooterDebrisConfig, voxelPhysics } from './destructionConfig';
import type { VoxelDamageCandidate, VoxelDamageEntry, VoxelDamagePlan, VoxelWorldBounds } from './VoxelImpact';
import { defaultVoxPalette, type ParsedVoxModel } from './VoxAsset';
import { paintLooseCube, particleSurface, type CellFinish, type VoxelSurface } from './VoxelSurface';

type ShellCell = Readonly<{x:number;y:number;z:number;colorIndex:number}>;
// Bind-pose coordinates are identical for every instance of the same VOX asset.
const shellCells=new WeakMap<ParsedVoxModel,readonly ShellCell[]>();

type VoxelPiece = {
  finish?: CellFinish;
  id: number;
  localPosition: Vector3;
  restLocalPosition: Vector3;
  localPitch: number;
  localYaw: number;
  colorIndex: number;
  particleIndex: number;
  gridX: number;
  gridY: number;
  gridZ: number;
  gridKey: number;
  chunkKey: string;
  isActive: boolean;
  depth01: number;
  indestructible?:boolean;
};

type RawVoxelPiece = {
  finish?: CellFinish;
  localPosition: Vector3;
  colorIndex: number;
  gridX: number;
  gridY: number;
  gridZ: number;
};

type RigidSegment = {
  name:string;
  select:(gridX:number,gridY:number,gridZ:number)=>boolean;
  impulse:Vector3;
  gridOffset?:Vector3;
  gridRotation?:Quaternion;
  gridShift?:(x:number,y:number,z:number)=>Vector3 | undefined;
};

type VoxelChunk = {
  particles: SolidParticleSystem;
  mesh: Mesh;
  activeCount: number;
};

export class VoxelModel {
  private readonly root: TransformNode;
  private readonly materials = new Map<number, StandardMaterial>();
  private readonly fragments: ModelDebris;
  private readonly localMin = new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
  private readonly localMax = new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);
  private readonly chunkSize = 24;

  private pieces: VoxelPiece[] = [];
  private shellSource?:ParsedVoxModel;
  private readonly piecesById = new Map<number, VoxelPiece>();
  private readonly piecesByGridKey = new Map<number, VoxelPiece>();
  private readonly chunks = new Map<string, VoxelChunk>();
  private readonly dirtyHiddenChunks = new Set<string>();
  private intactMaterial: StandardMaterial | null = null;
  private palette: Color3[] = defaultVoxPalette;
  private nextPieceId = 1;
  private activePieceCount = 0;
  private gridSizeX = 1;
  private gridSizeY = 1;
  private gridSizeZ = 1;
  private gridOrigin = Vector3.Zero();
  private floorAnchors?: VoxelPiece[];
  private chipRemainder = 0;
  private collapseSteps?:Generator<void>;
  private readonly pendingSections:{mesh:Mesh;mass:number;velocity:Vector3}[]=[];
  private solidBody?: ReturnType<typeof createVoxelSolidBody>;
  private hasLocalDeformation = false;
  private mirroredX = false;
  private maxLocalCenterDistanceSquared = 0;
  private worldBoundsCache?: VoxelWorldBounds;

  private constructor(
    private readonly scene: Scene,
    private readonly voxelSize: number,
    private readonly debrisController: VoxelDebrisController,
    position: Vector3,
    private rotationY: number,
    private readonly surface?: VoxelSurface,
    private readonly chipSize = voxelSize
  ) {
    this.fragments = new ModelDebris(scene, chipSize, debrisController, this);
    this.root = new TransformNode('voxel-model-root', scene);
    this.root.position = position;
    this.root.rotation.y = rotationY;
  }

  static fromData(scene: Scene, data: ParsedVoxModel, position: Vector3,
    debris: VoxelDebrisController, voxelSize: number, rotationY = 0, surface?: VoxelSurface): VoxelModel {
    const model = new VoxelModel(scene, voxelSize, debris, position, rotationY, surface);
    model.build(data);
    return model;
  }

  /** A skinned mesh already renders these cells. Keep only the CPU grid for hits and debris. */
  static forSkinnedShell(scene: Scene, data: ParsedVoxModel, debris: VoxelDebrisController,
    voxelSize: number, chipSize = voxelSize): VoxelModel {
    const model = new VoxelModel(scene, voxelSize, debris, Vector3.Zero(), 0, undefined, chipSize);
    model.shellSource=data;
    model.build(data, false);
    return model;
  }

  getIntactMeshes(): Mesh[] {
    return Array.from(this.chunks.values(), chunk => chunk.mesh);
  }

  /** The imported zombie rebuilds its skinned shell only after a voxel is removed. */
  getActiveVoxels(): ShellCell[] {
    if(this.shellSource){
      let cells=shellCells.get(this.shellSource);
      if(!cells){
        // Skinned models index a single chunk in the original file order.
        cells=this.shellSource.voxels.map(v=>({x:v.x,y:v.z,z:v.y,colorIndex:v.colorIndex}));
        shellCells.set(this.shellSource,cells);
      }
      const active:ShellCell[]=[];
      for(const piece of this.piecesByGridKey.values())active.push(cells[piece.particleIndex]);
      return active;
    }
    return Array.from(this.piecesByGridKey.values(),piece=>({
      x:piece.gridX,y:piece.gridY,z:piece.gridZ,colorIndex:piece.colorIndex
    }));
  }

  /** Froxel faces forward along the opposite depth axis; preserve its X direction. */
  setMirroredX(mirrored:boolean):void {
    if(this.mirroredX===mirrored)return;
    this.mirroredX=mirrored;
    this.root.scaling.x=mirrored ? -1:1;
    this.worldBoundsCache=undefined;
    this.root.computeWorldMatrix(true);
  }

  hitLooseDebris(mesh: AbstractMesh, point: Vector3, direction: Vector3, radius: number): boolean {
    return this.fragments.hitLooseDebris(mesh, point, direction, radius);
  }

  enableFloorSupport(floorY: number): void {
    this.fragments.floorY = floorY;
    this.floorAnchors = this.pieces.filter(piece =>
      Math.abs(this.root.position.y + piece.localPosition.y - this.voxelSize / 2 - floorY) < this.voxelSize * 0.001);
    this.refreshSolidBody();
  }

  setStaticCollisionEnabled(enabled: boolean): void {
    if (enabled) {
      this.refreshSolidBody();
      return;
    }
    this.solidBody?.dispose();
    this.solidBody = undefined;
  }

  private mobile = false;

  enableCoreSupport(isCore: (depth: number) => boolean): void {
    this.mobile = true;
    this.floorAnchors = [];
    for (const piece of this.pieces) {
      if (isCore(piece.depth01)) this.floorAnchors.push(piece);
    }
  }

  enableExplicitCoreSupport(isCore: (colorIndex:number) => boolean): void {
    this.mobile=true;
    this.floorAnchors=[];
    for(const piece of this.pieces) {
      const core=isCore(piece.colorIndex);
      piece.depth01=core ? 1 : 0;
      piece.indestructible=core;
      if (core) this.floorAnchors.push(piece);
    }
  }

  setPose(feet: Vector3, yaw: number, tilt=this.root.rotation.x): void {
    if(this.root.position.equals(feet) && this.rotationY===yaw && this.root.rotation.x===tilt)return;
    this.worldBoundsCache=undefined;
    if(!this.root.position.equals(feet))this.root.position.copyFrom(feet);
    if(this.rotationY!==yaw)this.root.rotation.y=this.rotationY=yaw;
    if(this.root.rotation.x!==tilt)this.root.rotation.x=tilt;
    this.root.computeWorldMatrix(true);
  }

  /** Sample a GPU-skinned shell only at impact. Its grid has no particle meshes. */
  sampleSkin(project:(x:number,y:number,z:number,world:Vector3)=>void):void {
    const inverse=this.root.computeWorldMatrix(true).clone().invert();
    this.hasLocalDeformation=true;
    this.worldBoundsCache=undefined;
    for(const piece of this.piecesByGridKey.values()){
      const p=piece.localPosition;
      project(piece.gridX,piece.gridY,piece.gridZ,p);
      Vector3.TransformCoordinatesToRef(p,inverse,p);
      this.maxLocalCenterDistanceSquared=Math.max(this.maxLocalCenterDistanceSquared,p.lengthSquared());
    }
  }

  setRegionYaw(select: (gridX: number, gridY: number, gridZ: number) => boolean,
    pivot: Vector3, yaw: number): void {
    const sin=Math.sin(yaw);
    const cos=Math.cos(yaw);
    const affectedChunks=new Set<string>();
    this.hasLocalDeformation=true;
    this.worldBoundsCache=undefined;

    for (const piece of this.pieces) {
      if (!select(piece.gridX,piece.gridY,piece.gridZ)) continue;
      const offset=piece.restLocalPosition.subtract(pivot);
      piece.localPosition.set(
        pivot.x+offset.x*cos+offset.z*sin,
        piece.restLocalPosition.y,
        pivot.z-offset.x*sin+offset.z*cos
      );
      piece.localYaw=yaw;
      this.maxLocalCenterDistanceSquared=Math.max(this.maxLocalCenterDistanceSquared,
        piece.localPosition.lengthSquared());
      const chunk=this.chunks.get(piece.chunkKey);
      const particle=chunk?.particles.particles[piece.particleIndex];
      if (particle) {
        particle.position.copyFrom(piece.localPosition);
        particle.rotation.y=yaw;
        affectedChunks.add(piece.chunkKey);
      }
    }

    for (const chunkKey of affectedChunks) this.chunks.get(chunkKey)?.particles.setParticles();
  }

  setRegionPitches(regions:readonly {
    select:(gridX:number,gridY:number,gridZ:number)=>boolean; pivot:Vector3; pitch:number;
    parentPivot?:Vector3; parentPitch?:number
  }[]):void {
    const affectedChunks=new Set<string>();
    const rotations=regions.map(region=>({
      ...region,sin:Math.sin(region.pitch),cos:Math.cos(region.pitch),
      parentSin:Math.sin(region.parentPitch ?? 0),parentCos:Math.cos(region.parentPitch ?? 0)
    }));
    this.hasLocalDeformation=true;
    this.worldBoundsCache=undefined;
    for(const piece of this.pieces) {
      if(!piece.isActive)continue;
      const region=rotations.find(item=>item.select(piece.gridX,piece.gridY,piece.gridZ));
      if(!region)continue;
      const offsetY=piece.restLocalPosition.y-region.pivot.y;
      const offsetZ=piece.restLocalPosition.z-region.pivot.z;
      let y=region.pivot.y+offsetY*region.cos-offsetZ*region.sin;
      let z=region.pivot.z+offsetY*region.sin+offsetZ*region.cos;
      if(region.parentPivot) {
        const parentY=y-region.parentPivot.y,parentZ=z-region.parentPivot.z;
        y=region.parentPivot.y+parentY*region.parentCos-parentZ*region.parentSin;
        z=region.parentPivot.z+parentY*region.parentSin+parentZ*region.parentCos;
      }
      piece.localPosition.set(piece.restLocalPosition.x,y,z);
      piece.localPitch=region.pitch+(region.parentPitch ?? 0);
      this.maxLocalCenterDistanceSquared=Math.max(this.maxLocalCenterDistanceSquared,
        piece.localPosition.lengthSquared());
      const chunk=this.chunks.get(piece.chunkKey);
      const particle=chunk?.particles.particles[piece.particleIndex];
      if(particle) {
        particle.position.copyFrom(piece.localPosition);
        particle.rotation.x=piece.localPitch;
        affectedChunks.add(piece.chunkKey);
      }
    }
    for(const chunkKey of affectedChunks) {
      const chunk=this.chunks.get(chunkKey);
      if(!chunk)continue;
      if(chunk.mesh.isEnabled())chunk.particles.setParticles();
      else this.dirtyHiddenChunks.add(chunkKey);
    }
  }

  setIntactVisibility(visibility:number):void {
    for(const chunk of this.chunks.values())chunk.mesh.visibility=visibility;
  }

  setIntactEnabled(enabled:boolean):void {
    for(const [key,chunk] of this.chunks) {
      if(enabled && this.dirtyHiddenChunks.delete(key))chunk.particles.setParticles();
      chunk.mesh.setEnabled(enabled);
    }
  }

  get remainingCells(): number { return this.activePieceCount; }

  disposeIntact(): void {
    this.collapseSteps=undefined;
    for(const {mesh} of this.pendingSections)mesh.dispose();
    this.pendingSections.length=0;
    this.solidBody?.dispose();
    this.solidBody=undefined;
    this.disposeIntactMeshes();
    this.root.dispose();
  }

  disposeAll(): void {
    this.debrisController.evictOwner(this);
    this.leaveLooseDebris();
  }

  leaveLooseDebris(): void {
    this.disposeIntact();
    this.debrisController.whenOwnerCleared(this,() => this.disposeMaterials());
  }

  private disposeMaterials(): void {
    for(const material of this.materials.values())material.dispose();
    this.materials.clear();
  }

  collapseRigidBands(splitRow:number, upperYaw:number):void {
    if(!this.activePieceCount)return;
    const lower:VoxelPiece[]=[],upper:VoxelPiece[]=[];
    for(const p of this.piecesByGridKey.values()) {
      (p.gridY<splitRow ? lower : upper).push(p);
      p.isActive=false;
    }
    for(const part of [lower,upper]) {
      if(!part.length)continue;
      const origin=this.groupOrigin(part), isUpper=part===upper;
      const mesh=buildRigidVoxelFragment(this.scene,part,this.voxelSize,this.palette,isUpper?upperYaw:0,origin);
      mesh.position.copyFrom(this.getWorldPosition(origin));
      mesh.rotation.set(this.root.rotation.x,this.rotationY,0);
      mesh.material=this.getMaterial(-1,this.palette);
      const side=isUpper?1:-1, mass=part.length*voxelPhysics.massKg;
      const speed=side*shooterDebrisConfig.detachedSplitSpeed;
      const velocity=new Vector3(speed*Math.cos(this.rotationY),shooterDebrisConfig.detachedLiftSpeed,-speed*Math.sin(this.rotationY));
      this.fragments.register(mesh,'section',mass,velocity,new Vector3(0,side*shooterDebrisConfig.detachedSpinSpeed,side*voxelPhysics.rollRadiansPerSecond),
        !isUpper || !lower.length ? ()=>new PhysicsAggregate(mesh,PhysicsShapeType.BOX,{mass,friction:voxelPhysics.sectionFriction,restitution:0},this.scene) : undefined);
    }
    this.activePieceCount=0;
    this.piecesByGridKey.clear();
    this.disposeIntact();
  }

  // Build hidden fragments during the fall. Activate all of them together on
  // the terminal animation key, including when a long frame skips that key.
  prepareCollapse():void {
    this.collapseSteps?.next();
  }

  collapseRigidSegments(segments:readonly RigidSegment[],staged=false):void {
    this.collapseSteps=this.buildSections(segments);
    if(!staged)this.finishCollapse();
  }

  private *buildSections(segments:readonly RigidSegment[]):Generator<void> {
    if(!this.activePieceCount)return;
    const groups=segments.map(segment=>({segment,pieces:[] as VoxelPiece[]}));
    for(const piece of this.piecesByGridKey.values()) {
      for(const group of groups)if(group.segment.select(piece.gridX,piece.gridY,piece.gridZ)){
        group.pieces.push(piece);
        break;
      }
    }
    yield;
    const sin=Math.sin(this.rotationY),cos=Math.cos(this.rotationY);
    for(const {segment,pieces} of groups) {
      if(!pieces.length)continue;
      // Grid offsets refer to the bind pose, not to the last sampled hit pose.
      if(segment.gridOffset && this.hasLocalDeformation)
        for(const piece of pieces)piece.localPosition.copyFrom(piece.restLocalPosition);
      // Some secondary joints (e.g. eyelids) finish translated within their parent fragment.
      if(segment.gridShift)for(const p of pieces){
        const shift=segment.gridShift(p.gridX,p.gridY,p.gridZ);
        if(!shift)continue;
        p.gridX+=shift.x; p.gridY+=shift.y; p.gridZ+=shift.z;
        p.localPosition.addInPlace(shift.scale(this.voxelSize));
      }
      const origin=this.groupOrigin(pieces);
      // Rigid, grid-aligned fragments can merge adjacent voxels of the same colour.
      const mesh=segment.gridOffset && !this.mirroredX
        ? buildRigidVoxelFragment(this.scene,pieces,this.voxelSize,this.palette,0,origin)
        : buildPosedVoxelFragment(this.scene,pieces,this.voxelSize,this.palette,origin,
          `fallen-${segment.name}`,this.mirroredX);
      const center=segment.gridRotation ? origin.applyRotationQuaternion(segment.gridRotation) : origin;
      mesh.position.copyFrom(this.getWorldPosition(segment.gridOffset ? center.add(segment.gridOffset) : center));
      if(segment.gridRotation){
        const world=Quaternion.RotationYawPitchRoll(this.rotationY,this.root.rotation.x,0);
        world.multiplyInPlace(segment.gridRotation).toEulerAnglesToRef(mesh.rotation);
      }else mesh.rotation.set(this.root.rotation.x,this.rotationY,0);
      mesh.material=this.getMaterial(-1,this.palette);
      const local=segment.impulse;
      const velocity=new Vector3(local.x*cos+local.z*sin,local.y,-local.x*sin+local.z*cos);
      const mass=Math.max(voxelPhysics.minSectionMassKg,pieces.length*voxelPhysics.massKg);
      mesh.setEnabled(false);
      mesh.isPickable=false;
      this.pendingSections.push({mesh,mass,velocity});
      yield;
    }
  }

  finishCollapse():void {
    if(!this.collapseSteps)return;
    while(!this.collapseSteps.next().done){ /* catch up after a long frame */ }
    for(const {mesh,mass,velocity} of this.pendingSections){
      mesh.setEnabled(true);
      this.fragments.register(mesh,'section',mass,velocity,
        new Vector3((Math.random()-0.5)*1.8,(Math.random()-0.5)*2.4,(Math.random()-0.5)*1.8),
        ()=>new PhysicsAggregate(mesh,PhysicsShapeType.BOX,{mass,friction:voxelPhysics.sectionFriction,restitution:voxelPhysics.sectionRestitution},this.scene));
    }
    this.pendingSections.length=0;
    this.activePieceCount=0;
    // Corpses can stay on the floor for several waves. Only their rigid fragments remain.
    this.pieces.length=0;
    this.piecesById.clear();
    this.piecesByGridKey.clear();
    this.floorAnchors=undefined;
    this.disposeIntact();
  }

  private refreshSolidBody(): void {
    this.solidBody?.dispose();
    this.solidBody = this.activePieceCount
      ? createVoxelSolidBody(this.root, Array.from(this.piecesByGridKey.values()), this.voxelSize, Vector3.Zero(), 0)
      : undefined;
  }

  getUnsupportedGroups(direct: readonly VoxelDamageCandidate[]): number[][] {
    if (!direct.length || !this.floorAnchors) return [];
    return findUnsupportedGroups(this.piecesByGridKey.values(), this.floorAnchors.filter(p => p.isActive),
      new Set(direct.map(c => c.voxelId)), p => this.faceNeighbors(p)).map(group => group.map(p => p.id));
  }

  hasIntactVoxels(): boolean {
    return this.activePieceCount > 0;
  }

  mayIntersectSphere(point: Vector3, radius: number): boolean {
    if (!this.activePieceCount) return false;
    // Rotating the model preserves distance from its root. Limb poses can increase it,
    // so deformation methods grow this conservative radius as they move voxel centers.
    const reach=Math.sqrt(this.maxLocalCenterDistanceSquared)+this.voxelSize*Math.sqrt(3)*0.5+radius;
    return Vector3.DistanceSquared(point,this.root.position)<=reach*reach;
  }

  getWorldBounds(): VoxelWorldBounds {
    if (!this.activePieceCount) return {min:this.root.position.clone(),max:this.root.position.clone()};
    if (this.worldBoundsCache) return {
      min:this.worldBoundsCache.min.clone(),max:this.worldBoundsCache.max.clone()
    };
    const min = new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
    const max = new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);

    if (this.hasLocalDeformation) {
      const half=new Vector3(this.voxelSize*0.5,this.voxelSize*0.5,this.voxelSize*0.5);
      for (const piece of this.piecesByGridKey.values()) {
        const worldPosition=this.getWorldPosition(piece.localPosition);
        min.minimizeInPlace(worldPosition.subtract(half));
        max.maximizeInPlace(worldPosition.add(half));
      }
      this.worldBoundsCache={min,max};
      return {min:min.clone(),max:max.clone()};
    }

    for (const x of [this.localMin.x, this.localMax.x]) {
      for (const y of [this.localMin.y, this.localMax.y]) {
        for (const z of [this.localMin.z, this.localMax.z]) {
          const worldPosition = this.getWorldPosition(new Vector3(x, y, z));

          min.minimizeInPlace(worldPosition);
          max.maximizeInPlace(worldPosition);
        }
      }
    }

    this.worldBoundsCache={min,max};
    return {min:min.clone(),max:max.clone()};
  }

  isIntactVoxel(id:number):boolean {
    return this.piecesById.get(id)?.isActive === true;
  }

  getSolidContactBounds(
    worldBounds?: VoxelWorldBounds,
    containsPoint?: (worldPosition: Vector3) => boolean
  ): (VoxelWorldBounds & {voxelId:number})[] {
    if (this.activePieceCount === 0) {
      return [];
    }

    const half = this.voxelSize * 0.5;
    const candidatePieces = worldBounds && !this.hasLocalDeformation
      ? this.getPiecesInLocalBounds(this.getLocalBounds(worldBounds))
      : this.piecesByGridKey.values();
    const sin=Math.sin(this.rotationY), cos=Math.cos(this.rotationY);
    const diagonal=Math.abs(sin*cos)>1e-6;
    const extent=diagonal ? half*(Math.abs(sin)+Math.abs(cos)) : half;
    const halfExtents=new Vector3(extent,half,extent);
    const contactBounds: (VoxelWorldBounds & {voxelId:number})[] = [];

    for (const piece of candidatePieces) {
      const worldPosition = this.getWorldPosition(piece.localPosition);

      if (worldBounds && !this.intersectsPieceBounds(worldPosition,worldBounds)) continue;
      if (containsPoint && !containsPoint(worldPosition)) {
        continue;
      }

      contactBounds.push({
        voxelId:piece.id,
        min: worldPosition.subtract(halfExtents),
        max: worldPosition.add(halfExtents),
        ...(diagonal && {footprint:{x:worldPosition.x,z:worldPosition.z,sin,cos,halfWidth:half,halfDepth:half}})
      });
    }

    return contactBounds;
  }

  getDamageCandidates(point: Vector3, radius:number): VoxelDamageCandidate[] {
    if (!this.mayIntersectSphere(point,radius))return [];
    // Posed limbs no longer follow the rest grid. Test the sphere in local space
    // instead of building world AABBs and temporary vectors for every cell.
    const center=this.getLocalPosition(point);
    const radiusSquared=radius*radius;
    const result:VoxelDamageCandidate[]=[];
    let pieces:Iterable<VoxelPiece>;
    if(this.hasLocalDeformation)pieces=this.piecesByGridKey.values();
    else {
      const extent=new Vector3(radius,radius,radius);
      pieces=this.getPiecesInLocalBounds({min:center.subtract(extent),max:center.add(extent)});
    }
    for(const piece of pieces){
      if(Vector3.DistanceSquared(center,piece.localPosition)>radiusSquared)continue;
      result.push({
        voxelId: piece.id,
        worldPosition: this.getWorldPosition(piece.localPosition),
        depth01: piece.depth01,
        impactStrength: 1,
        indestructible:piece.indestructible,
        gridX:piece.gridX,
        gridY:piece.gridY,
        gridZ:piece.gridZ
      });
    }
    return result;
  }

  private *faceNeighbors(piece: VoxelPiece): IterableIterator<VoxelPiece> {
    for (const [dx, dy, dz] of faceOffsets) {
      const x = piece.gridX + dx, y = piece.gridY + dy, z = piece.gridZ + dz;
      if (x < 0 || x >= this.gridSizeX || y < 0 || y >= this.gridSizeY || z < 0 || z >= this.gridSizeZ) continue;
      const neighbor = this.piecesByGridKey.get(voxelGridKey(x, y, z, this.gridSizeX, this.gridSizeY));
      if (neighbor) yield neighbor;
    }
  }

  detachSection(select:(x:number,y:number,z:number)=>boolean):boolean {
    const ids:number[]=[];
    for(const p of this.piecesByGridKey.values()){
      if(!p.indestructible && select(p.gridX,p.gridY,p.gridZ))ids.push(p.id);
    }
    return ids.length>0 && this.applyDamagePlan({removedVoxelIds:[],debrisEntries:[]},[ids],1,0);
  }

  applyDamagePlan(damagePlan: VoxelDamagePlan, groups: readonly number[][] = [], groupSlots = 0,
    physicalFragmentCount = Number.POSITIVE_INFINITY): boolean {
    if (this.activePieceCount === 0 || (!damagePlan.removedVoxelIds.length && !groups.length)) {
      return false;
    }

    const debrisByVoxelId = new Map(damagePlan.debrisEntries.map((entry) => [entry.voxelId, entry]));
    const damagePieces: Array<{ piece: VoxelPiece; damage: VoxelDamageEntry }> = [];
    const detachedGroups=groups.slice(0,groupSlots).map(group => {
      const pieces=group.map(id=>this.piecesById.get(id)!).filter(Boolean);
      return fractureConnectedGroup(pieces,shooterDebrisConfig.detachedFractureMinLength);
    });
    const removedParticles = new Map<string, number[]>();
    let removedPieceCount = 0;

    for (const voxelId of damagePlan.removedVoxelIds.concat(...groups)) {
      const piece = this.piecesById.get(voxelId);

      if (!piece?.isActive) {
        continue;
      }

      removedPieceCount += 1;
      piece.isActive = false;
      this.activePieceCount -= 1;
      this.piecesByGridKey.delete(piece.gridKey);
      let indices = removedParticles.get(piece.chunkKey);
      if (!indices) removedParticles.set(piece.chunkKey, indices = []);
      indices.push(piece.particleIndex);

      const chunk = this.chunks.get(piece.chunkKey);
      const particle = chunk?.particles.particles[piece.particleIndex];

      if (chunk) {
        chunk.activeCount -= 1;
      }

      if (particle) {
        particle.isVisible = false;
        particle.scaling.setAll(0);
      }

      const damage = debrisByVoxelId.get(piece.id);

      if (damage) {
        damagePieces.push({ piece, damage });
      }
    }

    if (removedPieceCount === 0) {
      return false;
    }
    this.worldBoundsCache=undefined;

    for (const [chunkKey, indices] of removedParticles) {
      const chunk = this.chunks.get(chunkKey);

      if (!chunk) {
        continue;
      }

      if (chunk.activeCount === 0) {
        this.dirtyHiddenChunks.delete(chunkKey);
        chunk.particles.dispose();
        this.chunks.delete(chunkKey);
      } else {
        if(chunk.mesh.isEnabled()) {
          // SPS updates its CPU arrays per range. Upload once after the last run.
          indices.sort((a, b) => a - b);
          let first = indices[0];
          for (let i = 0; i < indices.length; i++) {
            const last = indices[i];
            if (indices[i + 1] === last + 1) continue;
            chunk.particles.setParticles(first, last, i === indices.length - 1);
            first = indices[i + 1];
          }
        } else this.dirtyHiddenChunks.add(chunkKey);
        if (chunk.mesh.isEnabled() && chunk.mesh.checkCollisions) {
          // The collision coordinator caches transformed triangles for each submesh.
          for (const subMesh of chunk.mesh.subMeshes) subMesh.refreshBoundingInfo();
        }
      }
    }

    if (this.floorAnchors && !this.mobile) this.refreshSolidBody();
    let fragmentIndex = 0;
    for (const detached of detachedGroups) {
      const all=detached.rigidParts.flat().concat(detached.fractureCells);
      const center=this.groupOrigin(all);
      detached.rigidParts.forEach((group,index) => {
        this.spawnDebrisGroup(group,center,index%2===0?-1:1,fragmentIndex<physicalFragmentCount);
        fragmentIndex += 1;
      });
      this.spawnFractureDebris(detached.fractureCells,center);
    }
    this.spawnDebrisPieces(damagePieces);

    if (this.activePieceCount === 0) {
      this.disposeIntactMeshes();
      this.root.dispose();
    }

    return true;
  }

  private build(model: ParsedVoxModel, render = true): void {
    this.gridSizeX = Math.round(model.size.x);
    this.gridSizeY = Math.round(model.size.z);
    this.gridSizeZ = Math.round(model.size.y);
    this.gridOrigin = new Vector3(
      -model.size.x * 0.5 * this.voxelSize,
      this.voxelSize * 0.5,
      -model.size.y * 0.5 * this.voxelSize
    );
    const pieces = model.voxels.map((voxel) => ({
      localPosition: new Vector3(
        (voxel.x - model.size.x * 0.5) * this.voxelSize,
        voxel.z * this.voxelSize + this.voxelSize * 0.5,
        (voxel.y - model.size.y * 0.5) * this.voxelSize
      ),
      colorIndex: voxel.colorIndex,
      gridX: voxel.x,
      gridY: voxel.z,
      gridZ: voxel.y
    }));

    if (render) this.buildPieces(pieces, model.palette);
    else {
      this.palette = model.palette;
      this.indexPieces('', pieces);
    }
  }

  private buildPieces(pieces: RawVoxelPiece[], palette: Color3[]): void {
    const sourceCube = MeshBuilder.CreateBox('voxel-intact-source', { size: this.voxelSize }, this.scene);
    this.palette = palette;
    if (!this.surface) {
      this.intactMaterial = new StandardMaterial('voxel-intact-material', this.scene);
      this.intactMaterial.specularColor = new Color3(0.04, 0.04, 0.04);
    }

    const rawPiecesByChunk = new Map<string, RawVoxelPiece[]>();

    for (const piece of pieces) {
      if (this.surface) piece.finish = this.surface.cell(piece.gridX,piece.gridY,piece.gridZ);
      const chunkKey = this.getChunkKey(piece.gridX, piece.gridY, piece.gridZ);
      const chunkPieces = rawPiecesByChunk.get(chunkKey);

      if (chunkPieces) {
        chunkPieces.push(piece);
      } else {
        rawPiecesByChunk.set(chunkKey, [piece]);
      }
    }

    for (const [chunkKey, chunkPieces] of rawPiecesByChunk) {
      const particles = new SolidParticleSystem(`voxel-intact-${chunkKey}`, this.scene, {
        updatable: true,
        computeBoundingBox: true
      });

      if (this.surface) particles.computeParticleTexture = false;
      particles.addShape(sourceCube, chunkPieces.length, {
        vertexFunction: this.surface && particleSurface(sourceCube,this.voxelSize,this.surface,chunkPieces),
        positionFunction: (particle: SolidParticle, index: number) => {
          const piece = chunkPieces[index];
          const color = palette[piece.colorIndex] ?? Color3.White();

          particle.position.copyFrom(piece.localPosition);
          if (!this.surface) particle.color = new Color4(color.r, color.g, color.b, 1);
        }
      });

      const mesh = particles.buildMesh();

      mesh.parent = this.root;
      mesh.material = this.surface?.material ?? this.intactMaterial;
      mesh.checkCollisions = false;
      mesh.isPickable = false;
      this.chunks.set(chunkKey, { particles, mesh, activeCount: chunkPieces.length });

      this.indexPieces(chunkKey, chunkPieces);
    }

    sourceCube.dispose();
    assignLayerDepths(this.pieces, this.voxelSize, this.localMin, this.localMax);
  }

  private indexPieces(chunkKey: string, chunkPieces: RawVoxelPiece[]): void {
    const half = this.voxelSize * 0.5;
    for (let particleIndex = 0; particleIndex < chunkPieces.length; particleIndex += 1) {
      const rawPiece = chunkPieces[particleIndex];
      const gridKey = voxelGridKey(rawPiece.gridX, rawPiece.gridY, rawPiece.gridZ, this.gridSizeX, this.gridSizeY);
      const piece: VoxelPiece = {
        id: this.nextPieceId,
        finish: rawPiece.finish,
        localPosition: rawPiece.localPosition,
        restLocalPosition: rawPiece.localPosition.clone(),
        localPitch: 0,
        localYaw: 0,
        colorIndex: rawPiece.colorIndex,
        particleIndex,
        gridX: rawPiece.gridX,
        gridY: rawPiece.gridY,
        gridZ: rawPiece.gridZ,
        gridKey,
        chunkKey,
        isActive: true,
        depth01: 0
      };

      this.pieces.push(piece);
      this.piecesById.set(piece.id, piece);
      this.piecesByGridKey.set(gridKey, piece);
      this.nextPieceId += 1;
      this.activePieceCount += 1;
      this.maxLocalCenterDistanceSquared=Math.max(this.maxLocalCenterDistanceSquared,
        rawPiece.localPosition.lengthSquared());
      this.localMin.minimizeInPlace(rawPiece.localPosition.subtract(new Vector3(half, half, half)));
      this.localMax.maximizeInPlace(rawPiece.localPosition.add(new Vector3(half, half, half)));
    }
  }

  private spawnDebrisPieces(entries: Array<{ piece: VoxelPiece; damage: VoxelDamageEntry }>): void {
    // Carry the fractional chip between impacts so single-voxel hits also average one in two.
    const quota = entries.length * shooterDebrisConfig.visibleChipFraction + this.chipRemainder;
    this.chipRemainder = quota % 1;
    const visible = Math.min(Math.floor(quota),this.shellSource
      ? shooterDebrisConfig.maxEnemyChipsPerImpact : shooterDebrisConfig.maxLooseChipsPerImpact);
    const physical = Math.min(visible,this.shellSource
      ? shooterDebrisConfig.physicalEnemyChipsPerImpact : shooterDebrisConfig.physicalChipsPerImpact,
      this.debrisController.freePhysicsSlots);
    for (let i = 0; i < visible; ++i) {
      const { piece, damage } = entries[Math.floor((i + 0.5) * entries.length / visible)];
      const body = Math.floor((i + 1) * physical / visible) > Math.floor(i * physical / visible);
      this.spawnLooseCube(piece, damage.linearVelocity, damage.angularVelocity, body);
    }
  }

  private spawnLooseCube(piece: VoxelPiece, velocity: Vector3, spin: Vector3, physical: boolean): void {
    const position = this.getWorldPosition(piece.localPosition);
    const color = this.palette[piece.colorIndex] ?? Color3.White();
    if (!physical && this.scene.getEngine().getCaps().instancedArrays) {
      const cube = DebrisCubeBatch.forScene(this.scene,this.surface).add(position,this.chipSize,color,undefined,piece.finish);
      if (this.surface) cube.rotation.y = this.rotationY;
      this.fragments.register(cube,'chip',0,velocity,spin);
      return;
    }
    const cube = MeshBuilder.CreateBox('voxel-debris', {size:this.chipSize}, this.scene);
    cube.position.copyFrom(position);
    if (this.surface && piece.finish) {
      paintLooseCube(cube,this.chipSize,this.surface,piece.finish);
      cube.rotation.y = this.rotationY;
    } else cube.material = this.getMaterial(piece.colorIndex,this.palette);
    const mass = voxelPhysics.massKg;
    this.fragments.register(cube,'chip',mass,velocity,spin,physical
      ? () => new PhysicsAggregate(cube,PhysicsShapeType.BOX,{mass,friction:voxelPhysics.chipFriction,restitution:0},this.scene)
      : undefined,color,this.surface,piece.finish);
  }

  private groupOrigin(pieces: readonly VoxelPiece[]): Vector3 {
    const origin=Vector3.Zero();
    for (const piece of pieces) origin.addInPlace(piece.localPosition);
    return origin.scaleInPlace(1/pieces.length);
  }

  private spawnDebrisGroup(pieces: VoxelPiece[], sharedOrigin: Vector3, side: number, physical = true): void {
    const origin=this.groupOrigin(pieces);
    const source = MeshBuilder.CreateBox('fragment-cell', { size: this.voxelSize }, this.scene);
    const particles = new SolidParticleSystem('fallen-section', this.scene, { updatable: false });
    particles.addShape(source, pieces.length, {
      vertexFunction: this.surface && particleSurface(source,this.voxelSize,this.surface,pieces),
      positionFunction: (particle: SolidParticle, index: number) => {
        const piece = pieces[index];
        piece.localPosition.subtractToRef(origin, particle.position);
        const color = this.palette[piece.colorIndex] ?? Color3.White();
        if (!this.surface) particle.color = new Color4(color.r, color.g, color.b, 1);
      }
    });
    const mesh = particles.buildMesh();
    source.dispose();
    mesh.position.copyFrom(this.getWorldPosition(origin));
    mesh.rotation.x = this.root.rotation.x;
    mesh.rotation.y = this.rotationY;
    mesh.material = this.surface?.material ?? this.getMaterial(-1, this.palette);
    mesh.isPickable = mesh.checkCollisions = false;
    const separation=origin.subtract(sharedOrigin);
    separation.y=0;
    if (separation.lengthSquared()<0.0001) separation.set(side,0,0);
    separation.normalize();
    const sin=Math.sin(this.rotationY), cos=Math.cos(this.rotationY);
    const velocity=new Vector3(
      separation.x*cos+separation.z*sin,
      shooterDebrisConfig.detachedLiftSpeed,
      -separation.x*sin+separation.z*cos
    ).scaleInPlace(shooterDebrisConfig.detachedSplitSpeed);
    velocity.y=shooterDebrisConfig.detachedLiftSpeed;
    const spin=new Vector3(0,side*shooterDebrisConfig.detachedSpinSpeed,side*voxelPhysics.rollRadiansPerSecond);
    this.fragments.register(mesh, 'section', pieces.length * voxelPhysics.massKg, velocity, spin,
      physical ? () => createVoxelSolidBody(mesh, pieces, this.voxelSize, origin, pieces.length * voxelPhysics.massKg) : undefined);
  }

  private spawnFractureDebris(pieces: readonly VoxelPiece[], center: Vector3): void {
    if (!pieces.length) return;
    const count=Math.min(pieces.length,shooterDebrisConfig.detachedFractureDebrisCount);
    for (let index=0;index<count;++index) {
      const piece=pieces[Math.min(pieces.length-1,Math.floor((index+0.5)*pieces.length/count))];
      const localDirection=piece.localPosition.subtract(center);
      if (localDirection.lengthSquared()<0.0001) localDirection.set(Math.random()-0.5,0,Math.random()-0.5);
      localDirection.y=0;
      localDirection.normalize();
      const sin=Math.sin(this.rotationY), cos=Math.cos(this.rotationY);
      const velocity=new Vector3(
        localDirection.x*cos+localDirection.z*sin,
        shooterDebrisConfig.detachedLiftSpeed,
        -localDirection.x*sin+localDirection.z*cos
      ).scaleInPlace(shooterDebrisConfig.detachedFractureSpeed);
      velocity.y=shooterDebrisConfig.detachedLiftSpeed;
      const spin=new Vector3(Math.random()-0.5,Math.random()-0.5,Math.random()-0.5)
        .scaleInPlace(shooterDebrisConfig.detachedFractureSpin);
      this.spawnLooseCube(piece,velocity,spin,this.debrisController.freePhysicsSlots > 0);
    }
  }

  private getChunkKey(gridX: number, gridY: number, gridZ: number): string {
    return `${Math.floor(gridX / this.chunkSize)}:${Math.floor(gridY / this.chunkSize)}:${Math.floor(gridZ / this.chunkSize)}`;
  }

  private getPiecesInLocalBounds(localBounds: VoxelWorldBounds): VoxelPiece[] {
    const half = this.voxelSize * 0.5;
    const minX = this.clampGridCoordinate(
      Math.ceil((localBounds.min.x - half - this.gridOrigin.x) / this.voxelSize - 0.0001),
      this.gridSizeX
    );
    const maxX = this.clampGridCoordinate(
      Math.floor((localBounds.max.x + half - this.gridOrigin.x) / this.voxelSize + 0.0001),
      this.gridSizeX
    );
    const minY = this.clampGridCoordinate(
      Math.ceil((localBounds.min.y - half - this.gridOrigin.y) / this.voxelSize - 0.0001),
      this.gridSizeY
    );
    const maxY = this.clampGridCoordinate(
      Math.floor((localBounds.max.y + half - this.gridOrigin.y) / this.voxelSize + 0.0001),
      this.gridSizeY
    );
    const minZ = this.clampGridCoordinate(
      Math.ceil((localBounds.min.z - half - this.gridOrigin.z) / this.voxelSize - 0.0001),
      this.gridSizeZ
    );
    const maxZ = this.clampGridCoordinate(
      Math.floor((localBounds.max.z + half - this.gridOrigin.z) / this.voxelSize + 0.0001),
      this.gridSizeZ
    );
    const result: VoxelPiece[] = [];

    if (minX > maxX || minY > maxY || minZ > maxZ) {
      return result;
    }

    for (let gridZ = minZ; gridZ <= maxZ; gridZ += 1) {
      for (let gridY = minY; gridY <= maxY; gridY += 1) {
        for (let gridX = minX; gridX <= maxX; gridX += 1) {
          const piece = this.piecesByGridKey.get(
            voxelGridKey(gridX, gridY, gridZ, this.gridSizeX, this.gridSizeY)
          );

          if (piece) result.push(piece);
        }
      }
    }

    return result;
  }

  private getLocalBounds(worldBounds: VoxelWorldBounds): VoxelWorldBounds {
    const min = new Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
    const max = new Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);

    for (const x of [worldBounds.min.x, worldBounds.max.x]) {
      for (const y of [worldBounds.min.y, worldBounds.max.y]) {
        for (const z of [worldBounds.min.z, worldBounds.max.z]) {
          const localPosition = this.getLocalPosition(new Vector3(x, y, z));

          min.minimizeInPlace(localPosition);
          max.maximizeInPlace(localPosition);
        }
      }
    }

    return { min, max };
  }

  private getLocalPosition(worldPosition: Vector3): Vector3 {
    const delta = worldPosition.subtract(this.root.position);
    const sin = Math.sin(this.rotationY);
    const cos = Math.cos(this.rotationY);
    const localX = (delta.x * cos - delta.z * sin)*(this.mirroredX ? -1:1);
    const tiltedZ = delta.x * sin + delta.z * cos;
    const tiltSin = Math.sin(this.root.rotation.x);
    const tiltCos = Math.cos(this.root.rotation.x);

    return new Vector3(
      localX,
      delta.y * tiltCos + tiltedZ * tiltSin,
      -delta.y * tiltSin + tiltedZ * tiltCos
    );
  }

  private clampGridCoordinate(value: number, gridSize: number): number {
    return Math.min(gridSize - 1, Math.max(0, value));
  }

  private intersectsPieceBounds(worldPosition: Vector3, worldBounds: VoxelWorldBounds): boolean {
    const half = this.voxelSize * 0.5;
    return (
      worldPosition.x + half >= worldBounds.min.x && worldPosition.x - half <= worldBounds.max.x &&
      worldPosition.y + half >= worldBounds.min.y && worldPosition.y - half <= worldBounds.max.y &&
      worldPosition.z + half >= worldBounds.min.z && worldPosition.z - half <= worldBounds.max.z
    );
  }

  private getWorldPosition(localPosition: Vector3): Vector3 {
    const sin = Math.sin(this.rotationY);
    const cos = Math.cos(this.rotationY);
    const tiltSin = Math.sin(this.root.rotation.x);
    const tiltCos = Math.cos(this.root.rotation.x);
    const tiltedY = localPosition.y * tiltCos - localPosition.z * tiltSin;
    const tiltedZ = localPosition.y * tiltSin + localPosition.z * tiltCos;

    const localX=localPosition.x*(this.mirroredX ? -1:1);
    return new Vector3(
      this.root.position.x + localX * cos + tiltedZ * sin,
      this.root.position.y + tiltedY,
      this.root.position.z - localX * sin + tiltedZ * cos
    );
  }

  private getMaterial(colorIndex: number, palette: Color3[]): StandardMaterial {
    const existing = this.materials.get(colorIndex);
    if (existing) {
      return existing;
    }

    const material = new StandardMaterial(`voxel-material-${colorIndex}`, this.scene);
    material.diffuseColor = palette[colorIndex] ?? Color3.White();
    material.specularColor = new Color3(0.04, 0.04, 0.04);

    this.materials.set(colorIndex, material);
    return material;
  }

  private disposeIntactMeshes(): void {
    for (const chunk of this.chunks.values()) {
      chunk.particles.dispose();
    }

    this.chunks.clear();
    this.intactMaterial?.dispose();
    this.intactMaterial = null;
  }

  removedIds(){
    const ids:number[]=[];
    for(const piece of this.piecesById.values())if(!piece.isActive)ids.push(piece.id);
    return ids;
  }
}
