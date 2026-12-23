// Local blocker bounds in metres. The workbench owns price and hit points.
export const barricadeConfig = {
  halfWidth:1.5, minZ:-.37, maxZ:.47, height:1.08, visualRadius:2,
  damageClip:{steps:5, firstHit:24, stride:28, duration:26, finalFrame:193, fps:24}
} as const;
