import HavokPhysics from '@babylonjs/havok';
import { HavokPlugin, MeshBuilder, PhysicsAggregate, PhysicsShapeType, Vector3 } from '@babylonjs/core';
import { VoxelModel } from '../../src/game/systems/destruction/VoxelModel';
import { VoxelDebrisController } from '../../src/game/systems/destruction/VoxelDebrisController';
import { collapseWalker } from '../../src/game/entities/enemies/Zombie/view/ImportedZombieAnatomy';

export async function setupBreakup(scene,data,cell,version){
  scene.enablePhysics(new Vector3(0,-12,0),new HavokPlugin(true,await HavokPhysics()));
  const floor=MeshBuilder.CreateBox('ground',{width:10,height:.2,depth:10},scene);
  floor.position.y=-.1;
  floor.isVisible=false;
  new PhysicsAggregate(floor,PhysicsShapeType.BOX,{mass:0,friction:.5},scene);
  const debris=new VoxelDebrisController(6);
  let model;
  return {
    split(cells){
      const voxels=cells.map(({x,y,z,colorIndex})=>({x,y:z,z:y,colorIndex}));
      model=VoxelModel.forSkinnedShell(scene,{...data,voxels},debris,cell);
      collapseWalker(model,Vector3.Zero(),0,cell,true,version);
    },
    update(dt){if(model)debris.update(dt);},
    reset(){
      model?.disposeAll();
      model=undefined;
    }
  };
}
