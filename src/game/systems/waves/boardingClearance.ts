import { observe } from '../../shared/combatProbe';
import type { Vector3 } from '@babylonjs/core';
import type { BoardingPort } from '../../levels/layout/BoardingPort';
import type { Enemy } from '../../entities/enemies/Enemy';
import { maxEnemiesBeforeBreach, maxEnemiesInBoardingPassage, maxWaitingBeforeNextPack } from './config';

export function boardingClearance(port:BoardingPort,doorPosition:Vector3,passable:boolean,
  enemies:readonly Enemy[],nextPack:boolean):boolean {
  // A sealed door needs no reinforcements while the previous group can still attack.
  const allowed=nextPack ? (passable ? maxWaitingBeforeNextPack : 0)
    : (passable ? maxEnemiesInBoardingPassage : maxEnemiesBeforeBreach)-1;
  const threshold=passable ? 0 : port.along(doorPosition);
  let waiting=0;
  for(const enemy of enemies){
    if(enemy.state==='dead' || port.along(enemy.position)<threshold)continue;
    if(++waiting>allowed){
      observe?.({kind:'blocked',reason:!passable?'closedDoor':nextPack?'nextPack':'passage'});
      return false;
    }
  }
  return true;
}
