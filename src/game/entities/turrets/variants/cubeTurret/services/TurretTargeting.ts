import { Ray, type Scene, Vector3 } from '@babylonjs/core';
import type { Enemy } from '../../../../enemies/Enemy';
import type { TurretSightBudget } from './TurretSightBudget';

export class TurretTargeting {
  target?: Enemy;
  private readonly candidates: Enemy[] = [];
  private candidateIndex = 0;
  private nextScanAt: number;

  constructor(private readonly scene: Scene, private readonly position: Readonly<Vector3>,
    private readonly range: number, private readonly targetRefreshSeconds: number,
    private readonly enemies: readonly Enemy[], private readonly muzzle: () => Vector3,
    private readonly sightBudget?: TurretSightBudget) {
    this.nextScanAt = Math.random() * targetRefreshSeconds;
  }

  forget(): void {
    this.target = undefined;
    this.nextScanAt = 0;
  }

  scan(time: number): boolean {
    if (this.target && !this.inRange(this.target)) this.forget();
    return this.scanCandidate(time);
  }

  private inRange(enemy: Enemy): boolean {
    return enemy.state !== 'dead' && Vector3.DistanceSquared(enemy.position, this.position) <= this.range * this.range;
  }
  clear(): void {
    this.target = undefined;
    this.candidates.length = this.candidateIndex = 0;
    this.nextScanAt = 0;
  }
  private scanCandidate(time: number): boolean {
    if (this.candidateIndex === this.candidates.length) {
      if (time < this.nextScanAt) return false;
      this.candidates.length = this.candidateIndex = 0;
      for (const enemy of this.enemies) if (this.inRange(enemy)) this.candidates.push(enemy);
      const origin = this.position;
      this.candidates.sort((a, b) => Vector3.DistanceSquared(a.position, origin) - Vector3.DistanceSquared(b.position, origin));
    }
    // Continue behind occluded candidates next frame instead of raycasting the whole crowd.
    while (this.candidateIndex < this.candidates.length) {
      const enemy = this.candidates[this.candidateIndex];
      if (!this.inRange(enemy)) { ++this.candidateIndex; continue; }
      const visible = this.canSee(enemy);
      if (visible === undefined) break;
      ++this.candidateIndex;
      if (visible) {
        this.target = enemy;
        this.candidates.length = this.candidateIndex = 0;
        this.nextScanAt = time + this.targetRefreshSeconds;
        return true;
      }
      if (this.target === enemy) this.target = undefined;
      break;
    }
    if (this.candidateIndex === this.candidates.length) this.nextScanAt = time + this.targetRefreshSeconds;
    return false;
  }
  canSee(enemy: Enemy): boolean | undefined {
    if (this.sightBudget && !this.sightBudget.tryAcquire()) return undefined;
    const origin = this.muzzle(), delta = enemy.aimPoint.subtract(origin), distance = delta.length();
    if (distance < 0.001) return true;
    const hit = this.scene.pickWithRay(new Ray(origin, delta.scale(1 / distance), distance), mesh => mesh.isPickable && mesh.checkCollisions && mesh.isEnabled());
    return !hit?.hit || (hit.pickedMesh !== null && enemy.ownsMesh(hit.pickedMesh));
  }
}
