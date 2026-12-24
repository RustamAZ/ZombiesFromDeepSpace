export const barrelVisualConfig = {
  heightMeters: 2,
  diameterMeters: 1.68,
  handScale: .16,
  staggerSeconds: .21,
  heightUnits: 34.035, // Base to the top of the folding handle.
  lidHeightUnits: 29,
  shakeSeconds: .6,
  burstSeconds: 1.15,
  jumpSeconds: .58
} as const;

export function barrelJumpHeight(progress:number){
  return .48*4*progress*(1-progress)-1.12*Math.max(0,1-progress*2.4)**2;
}
