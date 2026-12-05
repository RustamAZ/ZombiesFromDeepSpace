import type { Vector3 } from '@babylonjs/core';
import type { SlidingDoor } from '../../../entities/doors/SlidingDoor';

/** Project a conservative enemy box onto a solid doorway, in the doorway's local axes. */
export class ClosedDoorOcclusion {
  private readonly screens: {
    slot: number; x: number; z: number; nx: number; nz: number; halfWidth: number;
    eyeDepth: number; eyeAcross: number; sealed: boolean;
  }[] = [];

  constructor(private readonly doors: readonly SlidingDoor[]) {}

  add(slot: number, position: Vector3, yaw: number, halfWidth: number): void {
    this.screens.push({slot, x:position.x, z:position.z, nx:Math.sin(yaw), nz:Math.cos(yaw),
      halfWidth, eyeDepth:0, eyeAcross:0, sealed:false});
  }

  update(eye: Readonly<Vector3>): void {
    for (const s of this.screens) {
      const door = this.doors[s.slot];
      s.sealed = door.state === 'closed' && !door.isDamaged;
      s.eyeDepth = (eye.x-s.x)*s.nx + (eye.z-s.z)*s.nz;
      s.eyeAcross = (eye.x-s.x)*s.nz - (eye.z-s.z)*s.nx;
    }
  }

  hides(feet: Readonly<Vector3>, eyeY: number, radius: number): boolean {
    for (const s of this.screens) {
      if (!s.sealed || Math.abs(s.eyeDepth) < 0.01) continue;
      const dx = feet.x-s.x, dz = feet.z-s.z;
      const depth = dx*s.nx + dz*s.nz;
      if (depth*Math.sign(s.eyeDepth) >= -radius) continue;
      const across = dx*s.nz - dz*s.nx;
      const door = this.doors[s.slot];
      const bottom = door.position.y, top = bottom + door.config.panelHeight;
      // Check both depth extrema. If their projected bounds fit, so does the entire box.
      const fits = (depthEdge: number) => {
        const t = s.eyeDepth / (s.eyeDepth - depthEdge);
        const center = s.eyeAcross + (across - s.eyeAcross)*t;
        return Math.abs(center) + radius*t < s.halfWidth &&
          eyeY + (feet.y-radius-eyeY)*t > bottom && eyeY + (feet.y+radius-eyeY)*t < top;
      };
      if (fits(depth-radius) && fits(depth+radius)) return true;
    }
    return false;
  }
}
