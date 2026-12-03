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
  select(candidates:readonly VoxelDamageCandidate[],contact:VoxelContactInfo):VoxelDamageCandidate[];
}

export class VoxelDamageTarget {
  private readonly layers = new VoxelImpactMaterialController();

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

  setModel(model:VoxelModel,structuralDamage=true,hitSelector?:VoxelHitSelector):void {
    this.model=model;
    this.structuralDamage=structuralDamage;
    this.hitSelector=hitSelector;
  }

  hitFromBlast(point: Vector3, normal: Vector3, impact: Impact, radius: number): void {
    this.onImpact?.(point, normal, impact);
    if(!this.canDestroy())return;
    this.model.chipBlastShell(point,radius,normal);
  }

  hit(point: Vector3, normal: Vector3, impact: Impact): boolean {
    return this.hitInternal(point,normal,impact,false);
  }

  hitConfirmed(point: Vector3, normal: Vector3, impact: Impact): boolean {
    return this.hitInternal(point,normal,impact,true);
  }

  private hitInternal(point: Vector3, normal: Vector3, impact: Impact, confirmed: boolean): boolean {
    const radius = impact.impactRadius;
    if (!this.model.hasIntactVoxels()) {
      if(confirmed)this.onImpact?.(point,normal,impact);
      return confirmed;
    }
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
    return this.model.applyDamagePlan(plan, groups, groups.length) || confirmed;
  }
}
