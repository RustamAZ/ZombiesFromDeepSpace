import type { Vector3 } from '@babylonjs/core';

export interface CrossingLane {
  readonly center: Vector3;
  readonly negative: Vector3;
  readonly positive: Vector3;
  blockedColumns: number;
}

export interface Breach {
  readonly center: Vector3;
  readonly revision: number;
  readonly lanes: readonly CrossingLane[];
  readonly bounds: { min: Vector3; max: Vector3 };
  signedDistance(point: Vector3): number;
}
