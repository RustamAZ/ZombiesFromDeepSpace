import { PhysicsShapeBox, ProximityCastResult, Quaternion, type Scene, ShapeCastResult, Vector3 } from '@babylonjs/core';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { playerConfig } from '../../entities/player/config';
import { boxDropConfig as cfg } from './config';

interface BoxSize { width:number; height:number; depth:number }

export function findBoxDrop(scene:Scene, feet:Vector3, forward:Vector3, size:BoxSize,
  blocked:(point:Vector3)=>boolean) {
  const physics=scene.getPhysicsEngine()?.getPhysicsPlugin();
  if (!(physics instanceof HavokPlugin)) return;
  const facing=Math.atan2(forward.x,forward.z);
  const reach=playerConfig.bodyRadius+cfg.playerGapMeters+size.depth/2;
  // Extend the probe back towards the capsule so a thin wall cannot fit in the gap.
  const extra=cfg.playerGapMeters/2;
  const shape=new PhysicsShapeBox(Vector3.Zero(),Quaternion.Identity(),
    new Vector3(size.width,size.height,size.depth+extra),scene);
  const near=new ProximityCastResult(), obstacle=new ProximityCastResult();
  const cast=new ShapeCastResult(), support=new ShapeCastResult();
  const travel=cfg.maxRiseMeters+cfg.maxFallMeters;
  try {
    for (const step of [0,1,-1,2,-2,3,-3,4]) {
      const yaw=facing+step*Math.PI/4;
      const rotation=Quaternion.RotationYawPitchRoll(yaw,0,0);
      const direction=new Vector3(Math.sin(yaw),0,Math.cos(yaw));
      const floor=feet.add(direction.scale(reach));
      const startPosition=floor.subtract(direction.scale(extra/2));
      startPosition.y+=size.height/2+cfg.maxRiseMeters;
      const query={shape,rotation,shouldHitTriggers:false};
      // A sweep alone can miss an obstacle already overlapping the start pose.
      physics.shapeProximity({...query,position:startPosition,maxDistance:cfg.clearanceMeters},near,obstacle);
      if (obstacle.hasHit) continue;
      const endPosition=startPosition.subtract(new Vector3(0,travel,0));
      physics.shapeCast({...query,startPosition,endPosition},cast,support);
      if (!support.hasHit || support.hitNormal.y<cfg.minSupportNormalY) continue;
      floor.y+=cfg.maxRiseMeters-travel*support.hitFraction+cfg.clearanceMeters;
      if (!blocked(floor)) return {floor,yaw};
    }
  } finally {
    shape.dispose();
  }
}
