import { Vector3 } from '@babylonjs/core';
import { VoxelImpactMaterialController } from './VoxelImpactMaterialController';
import type {
  VoxelContactInfo, VoxelDamageCandidate, VoxelMaterialType
} from './VoxelImpact';
import type { VoxelModel } from './VoxelModel';
import type { Impact } from '../../entities/projectiles/Projectile';
import { VoxelLayerResolver } from './VoxelLayerResolver';
import type { FrameMetrics } from '../diagnostics/FrameMetrics';

type ImpactReaction = (point: Vector3, normal: Vector3, impact: Impact) => void;

export interface VoxelHitSelector {
  readonly confirmedHitSearchRadius?:number;
  select(candidates:readonly VoxelDamageCandidate[],contact:VoxelContactInfo):VoxelDamageCandidate[];
}

export class VoxelDamageTarget {
  private readonly layers = new VoxelImpactMaterialController();
  private profiler?:FrameMetrics;
  private afterDamage?: (removed: readonly number[], detached: readonly number[][]) => void;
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

  setHitProfiler(profiler:FrameMetrics|undefined):void { this.profiler=profiler; }
  setAfterDamage(callback: (removed: readonly number[], detached: readonly number[][]) => void): void {
    this.afterDamage = callback;
  }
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
    this.hitConfirmed(point, normal, { ...impact, impactRadius: radius });
  }

  hit(point: Vector3, normal: Vector3, impact: Impact): boolean {
    return this.hitInternal(point,normal,impact,false);
  }

  hitConfirmed(point: Vector3, normal: Vector3, impact: Impact): boolean {
    return this.hitInternal(point,normal,impact,true);
  }

  private hitInternal(point: Vector3, normal: Vector3, impact: Impact, confirmed: boolean): boolean {
    const profiler=this.profiler;
    if(!profiler)return this.applyHit(point,normal,impact,confirmed);
    const started=profiler.stamp(), before=this.model.remainingCells;
    const hit=this.applyHit(point,normal,impact,confirmed);
    profiler.addZombie('damage',profiler.stamp()-started);
    if(hit)profiler.noteHit(before-this.model.remainingCells);
    return hit;
  }

  private applyHit(point: Vector3, normal: Vector3, impact: Impact, confirmed: boolean): boolean {
    const radius = confirmed && this.hitSelector
      ? Math.max(impact.impactRadius,this.hitSelector.confirmedHitSearchRadius ?? 0)
      : impact.impactRadius;
    if (!this.model.hasIntactVoxels()) {
      if(confirmed)this.onImpact?.(point,normal,impact);
      return confirmed;
    }
    // A fatal impact can change the actor's state before the same hit sheds its shell.
    const canDestroy=this.canDestroy();
    const profiler=this.profiler;
    const start=profiler?.stamp() ?? 0;
    if(canDestroy)this.beforeDamage?.();
    const search=profiler?.stamp() ?? 0;
    profiler?.addImpact('pose',search-start);
    const candidates = this.model.getDamageCandidates(point,radius);
    profiler?.addImpact('search',profiler.stamp()-search);
    if (!candidates.length) {
      if(confirmed)this.onImpact?.(point,normal,impact);
      return confirmed;
    }
    this.onImpact?.(point, normal, impact);
    if(!canDestroy)return true;
    const contact: VoxelContactInfo = {
      contactPoint: point, projectileSurfaceNormal: normal, penetration: impact.penetration, depth: radius
    };
    const selection=profiler?.stamp() ?? 0;
    const shellCandidates=this.hitSelector ? candidates : candidates.filter(candidate=>!candidate.indestructible);
    const request = { contact, candidates:shellCandidates, material: this.material };
    const selected=this.hitSelector?.select(candidates,contact);
    const direct = selected ?? (impact.forceDestruction ? shellCandidates : this.layers.getDestructibleCandidates(request))
      .sort((a, b) => Vector3.DistanceSquared(a.worldPosition, point) - Vector3.DistanceSquared(b.worldPosition, point))
      .slice(0, Math.max(0, Math.floor(impact.damage)));
    const apply=profiler?.stamp() ?? 0;
    profiler?.addImpact('search',apply-selection);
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
    const applied=this.model.applyDamagePlan(plan, groups, groups.length);
    const shell=profiler?.stamp() ?? 0;
    profiler?.addImpact('apply',shell-apply);
    if(applied)this.afterDamage?.(plan.removedVoxelIds, groups);
    profiler?.addImpact('shell',profiler.stamp()-shell);
    return applied || confirmed;
  }
}
