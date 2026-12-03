// Voxel fragments still collide with the world, but moving enemy blockers should not
// inject extra velocity into them when a zombie walks through a fresh hit.
export const voxelDebrisMembership = 1 << 20;
export const nonVoxelDebrisCollideMask = ~voxelDebrisMembership;
