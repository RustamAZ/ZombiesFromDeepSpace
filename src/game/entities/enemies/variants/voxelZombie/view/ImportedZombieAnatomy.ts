import { Vector3 } from '@babylonjs/core';
import type { VoxelModel } from '../../../../../systems/destruction/VoxelModel';
import { zombieImportedVisualConfig as importedCfg } from '../config';
import type { ImportedZombieVisual } from './ImportedZombieAsset';

type SegmentPitches = ReturnType<ImportedZombieVisual['getSegmentPitches']>;
const neutralPose: SegmentPitches = { body: 0, head: 0, armL: 0, armR: 0, legL: 0, legR: 0 };

export function poseImportedVoxels(model: VoxelModel, size: number, p: SegmentPitches = neutralPose): void {
  const bodyPivot = new Vector3(0, 6 * size, 0);
  // The hidden VOX model faces the other depth direction, so pitch is inverted.
  // This CPU update happens on impact only; the visible shell stays GPU skinned.
  model.setRegionPitches([
    {
      select: (_x, y) => y >= 12, pivot: new Vector3(0, 12 * size, 0), pitch: -p.head,
      parentPivot: bodyPivot, parentPitch: -p.body
    },
    {
      select: (x, y) => y >= 6 && y <= 11 && x >= 11,
      pivot: new Vector3(0, 10.5 * size, 0), pitch: -p.armL,
      parentPivot: bodyPivot, parentPitch: -p.body
    },
    {
      select: (x, y) => y >= 6 && y <= 11 && x <= 3,
      pivot: new Vector3(0, 10.5 * size, 0), pitch: -p.armR,
      parentPivot: bodyPivot, parentPitch: -p.body
    },
    {
      select: (_x, y) => y >= 6 && y <= 11,
      pivot: bodyPivot, pitch: -p.body
    },
    {
      select: (x, y) => y <= 5 && x >= 8,
      pivot: bodyPivot, pitch: -(p.body + p.legL)
    },
    {
      select: (_x, y) => y <= 5,
      pivot: bodyPivot, pitch: -(p.body + p.legR)
    }
  ]);
}

export function collapseImportedBody(model: VoxelModel): void {
  const speed = importedCfg.deathFragmentSpeed, lift = importedCfg.deathFragmentLift;
  model.collapseRigidSegments([
    { name: 'head', select: (_x, y) => y >= 12, impulse: new Vector3(0, lift * 1.55, speed * 0.2) },
    {
      name: 'arm-l', select: (x, y) => x >= 11 && y >= 6 && y <= 11,
      impulse: new Vector3(speed, lift, speed * 0.15)
    },
    {
      name: 'arm-r', select: (x, y) => x <= 3 && y >= 6 && y <= 11,
      impulse: new Vector3(-speed, lift, speed * 0.15)
    },
    {
      name: 'body', select: (_x, y) => y >= 6 && y <= 11,
      impulse: new Vector3(0, lift * 0.65, -speed * 0.25)
    },
    {
      name: 'leg-l', select: (x, y) => x >= 8 && y <= 5,
      impulse: new Vector3(speed * 0.45, lift * 0.55, -speed * 0.35)
    },
    {
      name: 'leg-r', select: (_x, y) => y <= 5,
      impulse: new Vector3(-speed * 0.45, lift * 0.55, -speed * 0.35)
    }
  ]);
}
