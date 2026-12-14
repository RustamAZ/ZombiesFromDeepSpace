import { AbstractMesh, Axis, Matrix, Ray, TransformNode, Vector3 } from '@babylonjs/core';

// Multi-material GLB nodes store their geometry on child meshes.
function surfaces(node:TransformNode) {
  return node instanceof AbstractMesh ? [node] : node.getChildMeshes(true);
}

// GLB buttons travel along local Z. Fit once in the released pose, before recording interaction points.
export function seatPanelButton(button:TransformNode, housing=button.parent):void {
  if (!(housing instanceof TransformNode)) throw new Error('Missing button housing for '+button.name);
  const world=button.computeWorldMatrix(true);
  const inward=Vector3.TransformNormal(Axis.Z,world).negate();
  const scale=inward.length();
  inward.normalize();
  const origin=button.getAbsolutePosition();
  let front=Infinity, back=-Infinity;
  for (const mesh of surfaces(button)) {
    mesh.computeWorldMatrix(true);
    for (const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld) {
      const depth=Vector3.Dot(corner.subtract(origin),inward);
      front=Math.min(front,depth);
      back=Math.max(back,depth);
    }
  }
  const depth=back-front;
  if (!(depth>0)) return;
  // Limit the probe to the immediate panel so a missing backing cannot pull the button across a room.
  const ray=new Ray(origin.add(inward.scale(front)),inward,depth*3);
  let nearest=Infinity;
  for (const mesh of surfaces(housing)) {
    if (mesh===button || mesh.isDescendantOf(button)) continue;
    mesh.computeWorldMatrix(true);
    const hit=ray.intersectsMesh(mesh);
    if (hit.hit) nearest=Math.min(nearest,hit.distance);
  }
  const gap=nearest-depth;
  if (!Number.isFinite(gap) || gap<=0) return;
  // Sink the rear edge by 3 mm. Absolute animation keys overwrite position on every press.
  button.setPreTransformMatrix(Matrix.Translation(0,0,-(gap+.003)/scale));
  button.computeWorldMatrix(true);
}
