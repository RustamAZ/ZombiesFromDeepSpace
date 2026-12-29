import { PhysicsShapeBox, ProximityCastResult, Quaternion, type Scene, Vector3 } from '@babylonjs/core';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import type { Enemy } from '../../entities/enemies/Enemy';
import { playerConfig } from '../../entities/player/config';
import type { RoomLayout } from '../../levels/layout/RoomLayout';
import type { NavigationGrid } from '../navigation/NavigationGrid';
import type { PlayerBlockers } from '../movement/PlayerBlockers';
import { recoveryConfig as cfg } from './config';

export function findRecoveryPoint(scene:Scene, layout:RoomLayout, grid:NavigationGrid,
  feet:Vector3, enemies:readonly Enemy[], blockers:PlayerBlockers):Vector3|undefined {
  const physics=scene.getPhysicsEngine()?.getPhysicsPlugin();
  if (!(physics instanceof HavokPlugin)) return;
  const id=layout.nearestRoomId(feet.x,feet.z);
  const center=layout.center(id);
  const radius=playerConfig.bodyRadius+cfg.sideClearanceMeters;
  const height=playerConfig.bodyHeight;
  const shape=new PhysicsShapeBox(Vector3.Zero(),Quaternion.Identity(),new Vector3(2*radius,height,2*radius),scene);
  const near=new ProximityCastResult(), obstacle=new ProximityCastResult();
  const query={shape,rotation:Quaternion.Identity(),shouldHitTriggers:false,maxDistance:0};
  const step=cfg.searchStepMeters;
  const limit=Math.hypot(layout.radius(id),layout.level.rooms[id].halfWidth ?? layout.radius(id));
  // Search from the middle outwards, preferring the player's side on each ring.
  const start=Math.atan2(feet.z-center.z,feet.x-center.x);
  try {
    for(let distance=0;distance<=limit;distance+=step){
      const count=Math.max(1,Math.ceil(2*Math.PI*distance/step));
      for(let i=0;i<count;i++){
        const angle=start+2*Math.PI*i/count;
        const point=center.add(new Vector3(distance*Math.cos(angle),0,distance*Math.sin(angle)));
        if(!layout.contains(id,point,radius))continue;
        const floor=grid.groundHeight(point.x,point.z);
        if(floor===undefined)continue;
        point.y=floor;
        if(!grid.passable(point,point) || blockers.overlaps(point,radius))continue;
        if(enemies.some(e=>e.state!=='dead' &&
          Math.hypot(e.position.x-point.x,e.position.z-point.z)<radius+e.config.personalSpaceRadius))continue;
        // Turrets and dropped items have physical bodies outside the navigation grid.
        point.y+=cfg.floorGapMeters;
        const position=point.add(new Vector3(0,height/2,0));
        physics.shapeProximity({...query,position},near,obstacle);
        if(!obstacle.hasHit)return point;
      }
    }
  } finally {
    shape.dispose();
  }
}
