import { Ray, Scene, Vector3 } from '@babylonjs/core';
import { VoxelDebrisController } from '../../../../../systems/destruction/VoxelDebrisController';
import type { HandItemActionContext } from '../../../HandItem';
import type { VacuumConfig } from '../config';
import type { VacuumCollector } from '../Vacuum';
import type { FrameMetrics } from '../../../../../systems/diagnostics/FrameMetrics';

export class DebrisCollector implements VacuumCollector {
  constructor(private readonly scene: Scene, private readonly debris: VoxelDebrisController,
    readonly canCollect: () => boolean, private readonly onCollected: () => void,
    private readonly profiler?: FrameMetrics) { }

  collectMany(context: HandItemActionContext, destination: Readonly<Vector3>, config: VacuumConfig, collector: object,
    limit: number, collected: () => void, cancelled: () => void): number {
    if (!this.canCollect()) return 0;
    const origin = context.aimRay.origin.add(context.aimRay.direction.scale(config.suctionOriginMeters));
    const profiler = this.profiler;
    const started = profiler?.stamp() ?? 0;
    const rayBefore = profiler?.vacuumValue('raycast') ?? 0;
    const conversionBefore = profiler?.vacuumValue('conversion') ?? 0;
    const count = this.debris.pullNearestBatch(origin, context.aimRay.direction,
      Vector3.FromArray(destination.asArray()), config.suctionRange,
      config.suctionHalfAngleRadians, config.pullSpeed, collector, limit, (from, to) => {
        const rayStarted = profiler?.stamp() ?? 0;
        const delta = to.subtract(from), distance = delta.length();
        if (distance <= 0.001) return false;
        const obstruction = this.scene.pickWithRay(new Ray(from, delta.scale(1 / distance), distance), mesh =>
          mesh.isEnabled() && mesh.isPickable && mesh.checkCollisions && !mesh.metadata?.voxelDebris);
        if (profiler) profiler.addVacuum('raycast', profiler.stamp() - rayStarted);
        if (!obstruction?.hit) return false;
        // A fragment can settle partly inside a damaged door or wall. If the only obstruction is
        // immediately around the fragment, treat the protruding piece as reachable instead of
        // leaving an impossible cleanup objective that blocks the next wave forever.
        return obstruction.distance < distance - config.embeddedDebrisTolerance;
      }, () => { collected(); this.onCollected(); }, cancelled,
      profiler ? elapsed => profiler.addVacuum('conversion', elapsed) : undefined);
    if (profiler) profiler.addVacuum('search', Math.max(0, profiler.stamp() - started -
      (profiler.vacuumValue('raycast') - rayBefore) -
      (profiler.vacuumValue('conversion') - conversionBefore)));
    return count;
  }

  updateDestination(destination: Readonly<Vector3>, collector: object): void {
    const started = this.profiler?.stamp() ?? 0;
    this.debris.retargetPulls(collector, Vector3.FromArray(destination.asArray()));
    if (this.profiler) this.profiler.addVacuum('retarget', this.profiler.stamp() - started);
  }

  cancel(collector: object): void { this.debris.cancelPulls(collector); }
}
