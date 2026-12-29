import type { Vector3 } from '@babylonjs/core';
import { playerConfig } from '../../entities/player/config';

/** Live world position at the base of a cylinder. Dimensions and offsets are in metres. */
export interface PlayerBlocker {
  readonly position: Vector3;
  readonly radius: number;
  readonly height: number;
  readonly bottomOffset?: number;
  readonly active?: () => boolean;
}

function overlapsHeight(blocker: PlayerBlocker, feet: Vector3) {
  const bottom = blocker.position.y + (blocker.bottomOffset ?? 0);
  return feet.y < bottom + blocker.height && feet.y + playerConfig.bodyHeight > bottom &&
    (!blocker.active || blocker.active());
}

/** One registry per map. These obstacles affect only the player, including recovery teleports. */
export class PlayerBlockers {
  private readonly entries = new Set<PlayerBlocker>();

  attach(blocker: PlayerBlocker) {
    this.entries.add(blocker);
    return () => { this.entries.delete(blocker); };
  }

  at(feet: Vector3): readonly PlayerBlocker[] {
    const result: PlayerBlocker[] = [];
    for (const blocker of this.entries) {
      if (overlapsHeight(blocker, feet)) result.push(blocker);
    }
    return result;
  }

  overlaps(feet: Vector3, radius: number) {
    for (const blocker of this.entries) {
      if (!overlapsHeight(blocker, feet)) continue;
      const dx = feet.x - blocker.position.x, dz = feet.z - blocker.position.z;
      if (dx*dx + dz*dz < (radius + blocker.radius + playerConfig.blockerGapMeters) ** 2) return true;
    }
    return false;
  }
}
