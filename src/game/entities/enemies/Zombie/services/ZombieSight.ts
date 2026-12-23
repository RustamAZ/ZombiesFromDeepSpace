import { approachConfig } from '../../targetingConfig';
import { type AbstractMesh, Ray, type Scene, Vector3 } from '@babylonjs/core';
import type { EnemyTarget } from '../../Enemy';
import type { VoxelZombieConfig } from '../config';

export class ZombieSight {
  headYaw = 0;
  private desiredHeadYaw = 0;
  private lastAimYaw = NaN;
  private lastAimTarget?: EnemyTarget|Vector3;
  private lastAimingAttack = false;

  constructor(private readonly scene: Scene, private readonly ownMeshes: ReadonlySet<AbstractMesh>,
    private readonly config: VoxelZombieConfig) { }

  turn(dt: number, feet: Vector3, yaw: number, target: EnemyTarget|Vector3, attacking: boolean): void {
    // Compare with the last aim event, so small incremental steering eventually triggers a turn.
    if (target !== this.lastAimTarget || (attacking && !this.lastAimingAttack) ||
      (yaw !== this.lastAimYaw && Math.abs(this.normalizeAngle(yaw - this.lastAimYaw)) >= this.config.headRetargetAngle)) {
      const p = target instanceof Vector3 ? target : target.eyes;
      this.desiredHeadYaw = this.clampAngle(this.normalizeAngle(Math.atan2(p.x - feet.x, p.z - feet.z) - yaw), this.config.headTurnLimit);
      this.lastAimYaw = yaw;
      this.lastAimTarget = target;
    }
    this.lastAimingAttack = attacking;
    const remaining = this.desiredHeadYaw - this.headYaw;
    if (remaining !== 0) {
      const step = this.config.headTurnSpeed * dt;
      this.headYaw = Math.abs(remaining) <= step ? this.desiredHeadYaw : this.headYaw + Math.sign(remaining) * step;
    }
  }

  canSee(feet: Vector3, bodyYaw: number, player: EnemyTarget, eyeOrigins?: readonly Vector3[]): boolean {
    const sightOrigin = feet.add(new Vector3(0, this.config.cell * (this.config.height - 1.5), 0));
    const center = player.feet.add(new Vector3(0, player.visibilityHeight * approachConfig.sight.centerFraction, 0));
    const horizontal = center.subtract(sightOrigin);
    horizontal.y = 0;
    const side = horizontal.lengthSquared() > 0.0001
      ? new Vector3(horizontal.z, 0, -horizontal.x).normalize().scaleInPlace(player.visibilityRadius)
      : new Vector3(player.visibilityRadius, 0, 0);
    const chest = player.feet.add(new Vector3(0, player.visibilityHeight * approachConfig.sight.chestFraction, 0));
    const samples = [
      player.eyes,
      chest,
      chest.add(side),
      chest.subtract(side),
      player.feet.add(new Vector3(0, player.visibilityHeight * approachConfig.sight.legFraction, 0))
    ];
    const visionYaw = bodyYaw + this.headYaw;
    const coneCos = Math.cos(this.config.sightAngle * Math.PI / 360);
    const origins = eyeOrigins ?? [sightOrigin];
    return samples.some(sample => {
      const sightDelta = sample.subtract(sightOrigin);
      const distance = sightDelta.length();
      if (distance > this.config.sightRange) return false;
      const horizontalDistance = Math.hypot(sightDelta.x, sightDelta.z);
      const insideProximity = horizontalDistance <= this.config.proximityAwarenessRadius;
      const insideCone = sightDelta.x * Math.sin(visionYaw) + sightDelta.z * Math.cos(visionYaw) >=
        horizontalDistance * coneCos;
      if (!insideProximity && !insideCone) return false;

      return origins.some(origin => {
        const rayDelta = sample.subtract(origin);
        const rayDistance = rayDelta.length();
        if (rayDistance < 0.001) return true;
        return !this.scene.pickWithRay(new Ray(origin, rayDelta.scale(1 / rayDistance), rayDistance), mesh =>
          mesh.checkCollisions && mesh.isPickable && mesh.isEnabled() &&
          !mesh.metadata?.voxelDebris && !this.ownMeshes.has(mesh))?.hit;
      });
    });
  }

  private normalizeAngle(angle: number): number {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  }

  private clampAngle(angle: number, limit: number): number {
    return Math.max(-limit, Math.min(limit, angle));
  }
}
