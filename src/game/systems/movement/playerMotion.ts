import type { Vector3 } from '@babylonjs/core';
import { playerConfig as config } from '../../entities/player/config';
import type { PlayerBlocker } from './PlayerBlockers';

export function limitPlayerVelocity(start: Vector3, velocity: Vector3, dt: number, blockers: readonly PlayerBlocker[]) {
  // Keep tangential movement and let Havok resolve the slide against nearby walls.
  for (const blocker of blockers) {
    const dx=start.x-blocker.position.x;
    const dz=start.z-blocker.position.z;
    const inward=-(dx*velocity.x+dz*velocity.z);
    if (inward<=0) continue;
    const distance=Math.hypot(dx,dz);
    const gap=distance-config.bodyRadius-blocker.radius-config.blockerGapMeters;
    const excess=inward-distance*Math.max(0,gap)/dt;
    if (excess<=0) continue;
    const correction=excess/(distance*distance);
    velocity.x+=dx*correction;
    velocity.z+=dz*correction;
  }
}

export function resolvePlayerContacts(start: Vector3, next: Vector3, blockers: readonly PlayerBlocker[]) {
  for (const blocker of blockers) {
    const minimumDistance=config.bodyRadius+blocker.radius+config.blockerGapMeters;
    const startX=start.x-blocker.position.x;
    const startZ=start.z-blocker.position.z;
    const moveX=next.x-start.x;
    const moveZ=next.z-start.z;
    const movementSquared=moveX*moveX+moveZ*moveZ;
    const startSquared=startX*startX+startZ*startZ;
    // Guard against tunnelling if physics redirected the movement.
    if(startSquared>=minimumDistance*minimumDistance && movementSquared>0.0000001 &&
      startX*moveX+startZ*moveZ < -1e-8) {
      const b=2*(startX*moveX+startZ*moveZ);
      const c=startSquared-minimumDistance*minimumDistance;
      const discriminant=b*b-4*movementSquared*c;
      if(discriminant>=0) {
        const contact=(-b-Math.sqrt(discriminant))/(2*movementSquared);
        if(contact>=0 && contact<=1) {
          const safe=Math.max(0,contact-0.001);
          next.x=start.x+moveX*safe;
          next.z=start.z+moveZ*safe;
        }
      }
    }
    const dx=next.x-blocker.position.x, dz=next.z-blocker.position.z;
    const distance=Math.hypot(dx,dz);
    if (distance>=minimumDistance) continue;
    const length=Math.sqrt(startSquared);
    const nx=distance>0.0001 ? dx/distance : length>0.0001 ? startX/length : 1;
    const nz=distance>0.0001 ? dz/distance : length>0.0001 ? startZ/length : 0;
    next.x=blocker.position.x+nx*minimumDistance;
    next.z=blocker.position.z+nz*minimumDistance;
  }
}
