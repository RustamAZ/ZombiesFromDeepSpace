import { Vector3 } from '@babylonjs/core';
import { EnemyController } from '../../../services/EnemyController';
import type { NavigationCell, NavigationGrid } from '../../../../../systems/navigation/NavigationGrid';
import type { Impact } from '../../../../projectiles/Projectile';
import type { VoxelZombieConfig } from '../config';

export interface ZombieObstacleBreaker {
  break(cell: NavigationCell, direction: Vector3, impact: Impact): boolean;
}

export class ZombieWallAttack {
  phase: 'idle' | 'windup' | 'recovery' = 'idle';
  lean = 0;
  private wallAttackTime = 0;
  private readonly wallAttackDirection = Vector3.Forward();
  private attackCell?: NavigationCell;
  private attackRevision?: number;

  constructor(private readonly grid: NavigationGrid, private readonly obstacleBreaker: ZombieObstacleBreaker, private readonly config: VoxelZombieConfig) { }

  update(dt: number, ai: EnemyController): void {
    const cell = ai.breachCell;
    if (this.phase === 'recovery') {
      this.wallAttackTime -= dt;
      const recovered = this.config.wallBreakRecovery - Math.max(0, this.wallAttackTime);
      this.lean = this.config.wallBreakLean * Math.max(0, 1 - recovered / this.config.wallBreakVisualRecovery);
      if (this.wallAttackTime > 0) return;
      this.phase = 'idle';
    }
    if (ai.state !== 'chase') {
      this.phase = 'idle';
      this.lean = 0;
      this.attackCell = undefined;
      return;
    }
    if (this.phase === 'idle') {
      if (!cell) return;
      this.attackCell = this.strikeTarget(ai.position, cell);
      if (!this.attackCell) return;
      this.attackRevision = this.attackCell.door?.revision;
      const center = this.attackCell.min.add(this.attackCell.max).scaleInPlace(0.5);
      const direction = center.subtract(ai.position);
      direction.y = 0;
      this.wallAttackDirection.copyFrom(direction.normalize());
      ai.yaw = Math.atan2(direction.x, direction.z);
      this.phase = 'windup';
      this.wallAttackTime = this.config.wallBreakWindup;
    }
    this.wallAttackTime -= dt;
    this.lean = this.config.wallBreakLean * (1 - Math.max(0, this.wallAttackTime) / this.config.wallBreakWindup);
    if (this.wallAttackTime > 0) return;
    // Other attackers may have cleared the original voxel during our swing.
    const feet = ai.position;
    const hit = this.attackCell && this.attackRevision === this.attackCell.door?.revision
      ? this.strikeTarget(feet, this.attackCell) : undefined;
    if (hit?.receiveHit) hit.receiveHit(this.config.wallBreakDamage);
    else if (hit) this.obstacleBreaker.break(hit, this.wallAttackDirection, {
      damage: this.config.wallBreakDamage, penetration: this.config.wallBreakPenetration,
      impactRadius: this.config.wallBreakRadius, forceDestruction: true,
      debrisVelocityScale: this.config.wallBreakDebrisVelocityScale
    });
    this.attackCell = undefined;
    this.phase = 'recovery';
    this.wallAttackTime = this.config.wallBreakRecovery;
  }

  private strikeTarget(feet: Vector3, cell: NavigationCell): NavigationCell | undefined {
    const reach = this.config.wallBreakReach;
    if (this.grid.canStrikeCell(feet, cell, reach)) return cell;
    const toward = cell.min.add(cell.max).scaleInPlace(0.5);
    return this.grid.breakableWithinReach(feet, toward, reach, cell.door);
  }
}
