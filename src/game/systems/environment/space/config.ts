export type SpaceEnvironmentConfig = {
  readonly panoramaUrl: string;
  readonly position: readonly [number, number, number];
  readonly diameter: number;
  readonly scale: readonly [number, number, number];
  readonly segments: number;
  readonly angularSpeed: number;
};

export const spaceEnvironmentConfig: SpaceEnvironmentConfig = {
  panoramaUrl: `${import.meta.env.BASE_URL}assets/images/environment/space-panorama-voxel-v5-dense.png`,
  position: [0, 0, 21],
  diameter: 240,
  scale: [1.25, 0.72, 1.25],
  segments: 32,
  angularSpeed: 0.0065
};
