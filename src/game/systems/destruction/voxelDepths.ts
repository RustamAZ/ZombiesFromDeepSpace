import { Vector3 } from '@babylonjs/core';
import { faceOffsets, voxelGridKey } from './voxelGrid';

interface LayerCell {
  readonly localPosition: Vector3;
  depth01: number;
}

export function assignLayerDepths(pieces: readonly LayerCell[], voxelSize: number,
  localMin: Vector3, localMax: Vector3): void {
  if (pieces.length <= 1) {
    for (const piece of pieces) {
      piece.depth01 = 0;
    }

    return;
  }

  const half = voxelSize * 0.5;
  const centerMin = localMin.add(new Vector3(half, half, half));
  const centerMax = localMax.subtract(new Vector3(half, half, half));
  const gridSizeX = Math.round((centerMax.x - centerMin.x) / voxelSize) + 1;
  const gridSizeY = Math.round((centerMax.y - centerMin.y) / voxelSize) + 1;
  const gridSizeZ = Math.round((centerMax.z - centerMin.z) / voxelSize) + 1;
  const gridCoordinates = pieces.map((piece) => ({
    x: Math.round((piece.localPosition.x - centerMin.x) / voxelSize),
    y: Math.round((piece.localPosition.y - centerMin.y) / voxelSize),
    z: Math.round((piece.localPosition.z - centerMin.z) / voxelSize)
  }));
  const pieceIndexByGridKey = new Map<number, number>();
  const surfaceDepths = new Int32Array(pieces.length);
  const queue = new Int32Array(pieces.length);

  surfaceDepths.fill(-1);

  for (let index = 0; index < gridCoordinates.length; index += 1) {
    const coordinate = gridCoordinates[index];

    pieceIndexByGridKey.set(
      voxelGridKey(coordinate.x, coordinate.y, coordinate.z, gridSizeX, gridSizeY),
      index
    );
  }

  let queueHead = 0;
  let queueTail = 0;

  for (let index = 0; index < gridCoordinates.length; index += 1) {
    const coordinate = gridCoordinates[index];
    const isSurface = faceOffsets.some(([offsetX, offsetY, offsetZ]) => {
      const neighborX = coordinate.x + offsetX;
      const neighborY = coordinate.y + offsetY;
      const neighborZ = coordinate.z + offsetZ;

      return neighborX < 0 || neighborX >= gridSizeX ||
        neighborY < 0 || neighborY >= gridSizeY ||
        neighborZ < 0 || neighborZ >= gridSizeZ ||
        !pieceIndexByGridKey.has(voxelGridKey(neighborX, neighborY, neighborZ, gridSizeX, gridSizeY));
    });

    if (isSurface) {
      surfaceDepths[index] = 0;
      queue[queueTail] = index;
      queueTail += 1;
    }
  }

  while (queueHead < queueTail) {
    const pieceIndex = queue[queueHead];
    const coordinate = gridCoordinates[pieceIndex];

    queueHead += 1;

    for (const [offsetX, offsetY, offsetZ] of faceOffsets) {
      const neighborX = coordinate.x + offsetX;
      const neighborY = coordinate.y + offsetY;
      const neighborZ = coordinate.z + offsetZ;

      if (neighborX < 0 || neighborX >= gridSizeX ||
        neighborY < 0 || neighborY >= gridSizeY ||
        neighborZ < 0 || neighborZ >= gridSizeZ) {
        continue;
      }

      const neighborIndex = pieceIndexByGridKey.get(voxelGridKey(
        neighborX,
        neighborY,
        neighborZ,
        gridSizeX,
        gridSizeY
      ));

      if (neighborIndex === undefined || surfaceDepths[neighborIndex] !== -1) {
        continue;
      }

      surfaceDepths[neighborIndex] = surfaceDepths[pieceIndex] + 1;
      queue[queueTail] = neighborIndex;
      queueTail += 1;
    }
  }

  const center = centerMin.add(centerMax).scale(0.5);
  const halfExtents = centerMax.subtract(centerMin).scale(0.5);
  const normalizedRadiusSquared = pieces.map((piece) => {
    const delta = piece.localPosition.subtract(center);
    const normalizedX = halfExtents.x > 0.0001 ? delta.x / halfExtents.x : 0;
    const normalizedY = halfExtents.y > 0.0001 ? delta.y / halfExtents.y : 0;
    const normalizedZ = halfExtents.z > 0.0001 ? delta.z / halfExtents.z : 0;

    return normalizedX * normalizedX + normalizedY * normalizedY + normalizedZ * normalizedZ;
  });
  const rankedPieceIndices = pieces
    .map((_, index) => index)
    .sort((first, second) =>
      surfaceDepths[first] - surfaceDepths[second] ||
      normalizedRadiusSquared[second] - normalizedRadiusSquared[first] ||
      first - second
    );
  const maxRank = rankedPieceIndices.length - 1;

  rankedPieceIndices.forEach((pieceIndex, rank) => {
    pieces[pieceIndex].depth01 = rank / maxRank;
  });
}
