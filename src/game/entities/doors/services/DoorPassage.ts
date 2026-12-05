import { Vector3 } from '@babylonjs/core';
import type { VoxelWorldBounds } from '../../../systems/destruction/VoxelImpact';
import type { CrossingLane } from '../../../systems/navigation/DoorCrossing';

/** Both leaves share one clearance profile, including the voxels behind the visible face. */
export class DoorPassage {
  revision = 0;
  passable = false;
  readonly bounds: VoxelWorldBounds;
  private readonly columns: number;
  private readonly occupied: Uint16Array;
  private readonly sin: number;
  private readonly cos: number;
  readonly lanes: (CrossingLane & { first: number; last: number })[] = [];
  private readonly occupiedDepths: Uint16Array;

  constructor(readonly center: Vector3, yaw: number, width: number,
    private readonly layers: number, private readonly cellSize: number,
    private readonly radius: number, private readonly height: number) {
    this.columns = Math.round(width / cellSize);
    this.occupied = new Uint16Array(this.columns * layers);
    this.occupiedDepths = new Uint16Array(this.columns);
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
    const halfWidth = this.columns * cellSize / 2;
    const depth = (layers + 1) * cellSize / 2;
    const extent = new Vector3(Math.abs(this.cos) * halfWidth + Math.abs(this.sin) * depth, 0,
      Math.abs(this.sin) * halfWidth + Math.abs(this.cos) * depth);
    this.bounds = {min: center.subtract(extent), max: center.add(extent)};
    const nearFace = depth + radius + 0.04;
    const normal = new Vector3(this.sin, 0, this.cos).scaleInPlace(nearFace);
    // Half-column offsets include both voxel centres and the seams between them.
    for (let i = 1; i < 2 * this.columns; ++i) {
      const offset = i * cellSize / 2 - halfWidth;
      if (Math.abs(offset) + radius >= width / 2) continue;
      const p = center.add(new Vector3(this.cos * offset, 0, -this.sin * offset));
      this.lanes.push({
        center: p, negative: p.subtract(normal), positive: p.add(normal), blockedColumns: 0,
        first: Math.ceil((offset - radius + halfWidth) / cellSize) - 1,
        last: Math.floor((offset + radius + halfWidth) / cellSize)
      });
    }
  }

  reset(): void {
    this.occupied.fill(0);
    this.occupiedDepths.fill(0);
    for (const lane of this.lanes) lane.blockedColumns = 0;
  }

  private changeColumn(column: number, delta: number): void {
    for (const lane of this.lanes)
      if (column >= lane.first && column <= lane.last) lane.blockedColumns += delta;
  }

  signedDistance(p: Vector3): number {
    return (p.x - this.center.x) * this.sin + (p.z - this.center.z) * this.cos;
  }

  blocksCrossing(from: Vector3, to: Vector3): boolean {
    if (this.passable) return false;
    return this.signedDistance(from) * this.signedDistance(to) < 0;
  }

  register(cell: VoxelWorldBounds): number {
    if (cell.min.y >= this.center.y + this.height - 0.01 || cell.max.y <= this.center.y + 0.025) return -1;
    const dx = (cell.min.x + cell.max.x) / 2 - this.center.x;
    const dz = (cell.min.z + cell.max.z) / 2 - this.center.z;
    const across = Math.round((dx * this.cos - dz * this.sin) / this.cellSize + (this.columns - 1) / 2);
    const depth = Math.round((dx * this.sin + dz * this.cos) / this.cellSize + this.layers / 2);
    const index = depth * this.columns + across;
    if (++this.occupied[index] === 1) {
      if (++this.occupiedDepths[across] === 1) this.changeColumn(across, 1);
    }
    return index;
  }

  /** A chip can affect clearance only when the last body-height voxel of a stack disappears. */
  remove(stack: number): boolean {
    if (stack < 0 || --this.occupied[stack] !== 0) return false;
    const column = stack % this.columns;
    if (--this.occupiedDepths[column] === 0) this.changeColumn(column, -1);
    return true;
  }

  canCross(confirmCrossing: () => boolean): boolean {
    for (let layer = 0; layer < this.layers; ++layer) {
      let run = 0;
      for (let i = 0; i < this.columns; ++i) {
        run = this.occupied[layer * this.columns + i] === 0 ? run + 1 : 0;
        if (run * this.cellSize > 2 * this.radius) break;
      }
      if (run * this.cellSize <= 2 * this.radius) return false;
    }
    // Openings in different layers can be offset. Confirm connectivity against the floor and walls.
    return confirmCrossing();
  }
}
