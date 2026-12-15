import type { Scene } from '@babylonjs/core';
import type { CubeTurret } from '../CubeTurret';
import { turretVisibilityConfig as cfg } from '../visibilityConfig';
import type { RoomVisibility } from '../../../../../systems/rooms/RoomVisibility';

type Detail = 'full' | 'hidden';

export class TurretVisualVisibility {
  private readonly states = new WeakMap<CubeTurret, Detail>();
  private readonly currentCounts = { simple: 0, hidden: 0, full: 0 };

  get counts(): Readonly<{ simple: number; hidden: number; full: number }> { return this.currentCounts; }

  update(scene: Scene, turrets: readonly CubeTurret[], rooms?:RoomVisibility): boolean {
    const camera = scene.activeCamera;
    if (!camera) {
      let full = 0;
      for (const turret of turrets) {
        turret.visual.setDetail('full');
        this.states.set(turret, 'full');
        ++full;
      }
      this.currentCounts.full = full;
      this.currentCounts.hidden = 0;
      return full > 0;
    }
    const view = camera.getViewMatrix().m;
    const projection = camera.getProjectionMatrix().m;
    const origin = camera.globalPosition;
    const extent = (scale: number) => Math.tan(Math.min(Math.PI / 2 - 0.01,
      Math.atan(1 / Math.abs(scale)) + cfg.viewMarginRadians));
    const tx = extent(projection[0]), ty = extent(projection[5]);
    const radius = cfg.boundingRadius;
    const mx = radius * Math.hypot(1, tx), my = radius * Math.hypot(1, ty);
    let full = 0, hidden = 0;
    for (const turret of turrets) {
      const p = turret.position;
      const dx = p.x - origin.x, dy = p.y + 0.8 - origin.y, dz = p.z - origin.z;
      const z = dx * view[2] + dy * view[6] + dz * view[10];
      const inView = z > 0 &&
        Math.abs(dx * view[0] + dy * view[4] + dz * view[8]) <= z * tx + mx &&
        Math.abs(dx * view[1] + dy * view[5] + dz * view[9]) <= z * ty + my;
      const maxDistance = cfg.visibleDistance +
        (this.states.get(turret) === 'full' ? cfg.distanceHysteresis : 0);
      const closeEnough = dx * dx + dy * dy + dz * dz <= maxDistance * maxDistance;
      const detail: Detail = inView && closeEnough && (!rooms || rooms.intersects(p.z,radius)) ? 'full' : 'hidden';
      this.states.set(turret, detail);
      turret.visual.setDetail(detail);
      if (detail === 'full') ++full;
      else ++hidden;
    }
    this.currentCounts.full = full;
    this.currentCounts.hidden = hidden;
    return full > 0;
  }
}
