import { MeshBuilder, type TransformNode, type Vector3 } from '@babylonjs/core';
import { PhysicsAggregate, type PhysicsAggregateParameters } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';

/** Havok owns contacts for solids that must also stop physical objects. */
export function attachPhysicalBlocker(mesh: TransformNode, options: PhysicsAggregateParameters = { mass: 0 },
  shape = PhysicsShapeType.BOX): PhysicsAggregate {
  mesh.computeWorldMatrix(true);
  return new PhysicsAggregate(mesh, shape, options, mesh.getScene());
}

/** Invisible box parented to a fixture. Dispose its body when removing the fixture. */
export function addStaticBlocker(root:TransformNode,name:string,
  size:Vector3,centerY:number):PhysicsAggregate {
  const mesh=MeshBuilder.CreateBox(name,{width:size.x,height:size.y,depth:size.z},root.getScene());
  mesh.parent=root;
  mesh.position.y=centerY;
  mesh.isVisible=false;
  mesh.isPickable=false;
  mesh.checkCollisions=false;
  mesh.metadata={placementBlocker:true};
  return attachPhysicalBlocker(mesh,{mass:0,friction:0.7,restitution:0});
}
