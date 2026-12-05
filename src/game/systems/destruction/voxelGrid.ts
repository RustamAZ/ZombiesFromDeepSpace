export const faceOffsets = [
  [-1, 0, 0], [1, 0, 0], [0, -1, 0],
  [0, 1, 0], [0, 0, -1], [0, 0, 1]
] as const;

export function voxelGridKey(x: number, y: number, z: number, sizeX: number, sizeY: number): number {
  return x + sizeX * (y + sizeY * z);
}
