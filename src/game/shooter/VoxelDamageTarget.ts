import { Vector3 } from '@babylonjs/core';
import { VoxelImpactMaterialController } from '../entities/voxel/VoxelImpactMaterialController';
import type {
  VoxelContactInfo, VoxelDamageCandidate, VoxelMaterialType
} from '../entities/voxel/VoxelImpact';
import type { VoxelModel } from '../entities/voxel/VoxelModel';
import type { Impact } from '../entities/projectiles/Projectile';
import { VoxelLayerResolver } from '../entities/voxel/VoxelLayerResolver';

type ImpactReaction = (point: Vector3, normal: Vector3, impact: Impact) => void;

export interface VoxelHitSelector {
  readonly allDebrisVisible?:boolean;
  readonly physicalDebrisLimit?:number;
  readonly confirmedHitSearchRadius?:number;
  select(candidates:readonly VoxelDamageCandidate[],contact:VoxelContactInfo):VoxelDamageCandidate[];
}

export class VoxelDamageTarget {
  private readonly layers = new VoxelImpactMaterialController();
  private hitTiming?: (elapsedMilliseconds:number)=>void;
  private afterDamage?:()=>void;
  private beforeDamage?:()=>void;

  constructor(model: VoxelModel, private readonly material: VoxelMaterialType, floorY?: number,
    private readonly onImpact?: ImpactReaction,private readonly canDestroy:()=>boolean=()=>true,
    explicitCoreColorIndex?:number,private structuralDamage=true,
    private hitSelector?:VoxelHitSelector) {
    this.model=model;
    if (floorY === undefined) {
      if(explicitCoreColorIndex===undefined) {
        const layers = new VoxelLayerResolver();
        model.enableCoreSupport(depth => !layers.getLayer(material,depth).destructible);
      } else model.enableExplicitCoreSupport(colorIndex=>colorIndex===explicitCoreColorIndex);
    } else {
      model.enableFloorSupport(floorY);
    }
  }

  model:VoxelModel;

  setHitTiming(record:(elapsedMilliseconds:number)=>void):void { this.hitTiming=record; }
  setAfterDamage(callback:()=>void):void { this.afterDamage=callback; }
  setBeforeDamage(callback:()=>void):void { this.beforeDamage=callback; }

  setModel(model:VoxelModel,structuralDamage=true,hitSelector?:VoxelHitSelector):void {
    this.model=model;
    this.structuralDamage=structuralDamage;
    this.hitSelector=hitSelector;
  }

  mayIntersectSphere(point:Vector3,radius:number):boolean {
    return this.model.mayIntersectSphere(point,radius);
  }

  hitFromBlast(point: Vector3, normal: Vector3, impact: Impact, radius: number): void {
    const started=this.hitTiming ? performance.now() : 0;
    try {
      this.onImpact?.(point, normal, impact);
      if(!this.canDestroy())return;
      this.beforeDamage?.();
      const before=this.model.remainingCells;
      this.model.chipBlastShell(point,radius,normal);
      if(this.model.remainingCells!==before)this.afterDamage?.();
    } finally {
      this.hitTiming?.(performance.now()-started);
    }
  }

  hit(point: Vector3, normal: Vector3, impact: Impact): boolean {
    return this.hitInternal(point,normal,impact,false);
  }

  hitConfirmed(point: Vector3, normal: Vector3, impact: Impact): boolean {
    return this.hitInternal(point,normal,impact,true);
  }

  private hitInternal(point: Vector3, normal: Vector3, impact: Impact, confirmed: boolean): boolean {
    if(!this.hitTiming)return this.applyHit(point,normal,impact,confirmed);
    const started=performance.now();
    try { return this.applyHit(point,normal,impact,confirmed); }
    finally { this.hitTiming(performance.now()-started); }
  }

  private applyHit(point: Vector3, normal: Vector3, impact: Impact, confirmed: boolean): boolean {
    const radius = confirmed && this.hitSelector
      ? Math.max(impact.impactRadius,this.hitSelector.confirmedHitSearchRadius ?? 0)
      : impact.impactRadius;
    if (!this.model.hasIntactVoxels()) {
      if(confirmed)this.onImpact?.(point,normal,impact);
      return confirmed;
    }
    if(this.canDestroy())this.beforeDamage?.();
    const bounds = this.model.getWorldBounds();
    if (Vector3.DistanceSquared(point, Vector3.Clamp(point, bounds.min, bounds.max)) > radius * radius) {
      if(confirmed)this.onImpact?.(point,normal,impact);
      return confirmed;
    }
    const extent = new Vector3(radius, radius, radius);
    const overlapBounds = { min: point.subtract(extent), max: point.add(extent) };
    const candidates = this.model.getDamageCandidates(overlapBounds)
      .filter(candidate => Vector3.DistanceSquared(candidate.worldPosition, point) <= radius * radius);
    if (!candidates.length) {
      if(confirmed)this.onImpact?.(point,normal,impact);
      return confirmed;
    }
    this.onImpact?.(point, normal, impact);
    if(!this.canDestroy())return true;
    const contact: VoxelContactInfo = {
      contactPoint: point, projectileSurfaceNormal: normal, penetration: impact.penetration, depth: radius
    };
    const shellCandidates=candidates.filter(candidate=>!candidate.indestructible);
    const request = { contact, candidates:shellCandidates, material: this.material };
    const selected=this.hitSelector?.select(candidates,contact);
    const destructible=impact.forceDestruction ? shellCandidates : this.layers.getDestructibleCandidates(request);
    const direct = selected ?? destructible
      .sort((a, b) => Vector3.DistanceSquared(a.worldPosition, point) - Vector3.DistanceSquared(b.worldPosition, point))
      .slice(0, Math.max(0, Math.floor(impact.damage)));
    if (!direct.length) return true;
    const groups = this.structuralDamage ? this.model.getUnsupportedGroups(direct) : [];
    const plan = this.layers.createDamagePlan(request, direct);
    if(impact.debrisVelocityScale!==undefined) {
      const scale=Math.max(0,impact.debrisVelocityScale);
      for(const entry of plan.debrisEntries) {
        entry.linearVelocity.scaleInPlace(scale);
        entry.angularVelocity.scaleInPlace(scale);
      }
    }
    if(this.hitSelector) {
      plan.allDebrisVisible=this.hitSelector.allDebrisVisible;
      plan.physicalDebrisLimit=this.hitSelector.physicalDebrisLimit;
    }
    const applied=this.model.applyDamagePlan(plan, groups, groups.length);
    if(applied)this.afterDamage?.();
    return applied || confirmed;
  }
}
