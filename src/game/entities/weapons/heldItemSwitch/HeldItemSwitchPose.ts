import type { TransformNode } from '@babylonjs/core';
import { heldItemSwitchConfig as config } from './config';

export class HeldItemSwitchPose {
  private depth = 0;

  setDepth(depth: number): void {
    this.depth = Math.max(0, Math.min(1, depth));
  }

  apply(root: TransformNode): void {
    const eased = this.depth * this.depth * (3 - 2 * this.depth);
    root.position.x += config.slideRightMeters * eased;
    root.position.y -= config.dropMeters * eased;
    root.position.z -= config.retractMeters * eased;
    root.rotation.x += config.pitchRadians * eased;
    root.rotation.z += config.rollRadians * eased;
  }
}
