import { Mesh, PhysicsShapeType, Vector3 } from '@babylonjs/core';
import { attachPhysicalBlocker } from '../../../systems/movement/physicalBlocker';
import type { NavigationGrid } from '../../../systems/navigation/NavigationGrid';

export function registerMapSolid(grid: NavigationGrid, mesh: Mesh, width: number, height: number, depth: number,
  walkable = false, octagonal = false) {
  const { x, y, z } = mesh.position, tilt = mesh.rotation.x, yaw = octagonal ? 0 : mesh.rotation.y;
  const run = depth * Math.cos(tilt), rise = -Math.sin(tilt) * depth;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const hx = (Math.abs(cos) * width + Math.abs(sin) * run) / 2, hz = (Math.abs(sin) * width + Math.abs(cos) * run) / 2;
  const solid={
    min: new Vector3(x-hx, y-rise/2-height/2, z-hz), max: new Vector3(x+hx, y-rise/2+height/2, z+hz),
    slope: -Math.tan(tilt), floor: walkable,
    footprint: yaw ? { x, z, sin, cos, halfWidth: width/2, halfDepth: run/2 } : undefined,
    octagonRadius: octagonal ? width/2 : undefined
  };
  grid.add(solid);
  mesh.isPickable = mesh.checkCollisions = true;
  const body=attachPhysicalBlocker(mesh, { mass: 0, friction: 0.65 },
    octagonal ? PhysicsShapeType.CONVEX_HULL : PhysicsShapeType.BOX);
  return ()=>{grid.remove(solid);body.dispose();};
}
