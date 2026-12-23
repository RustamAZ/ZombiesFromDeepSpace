type Point3=[number,number,number];
import type { RoomKind } from '../contracts/config';
import { recoveryConfig as cfg } from './config';

export interface RecoveryState {
  kind:RoomKind;
  zombieCount:number;
  scrapCount:number;
  // Positions are resolved only after the new ship geometry exists.
  residents?:{position:Point3;hp:number}[];
  scrap?:Point3[];
  ejected:boolean;
}

export function rollRecovery(kind:RoomKind,random=Math.random):RecoveryState {
  let roll=random()*cfg.variants.reduce((sum,v)=>sum+v.weight,0);
  const variant=cfg.variants.find(v=>(roll-=v.weight)<0)!;
  return {kind,zombieCount:variant.enemies
    ? cfg.minZombies+Math.floor(random()*(cfg.maxZombies-cfg.minZombies+1)) : 0,
    scrapCount:variant.trash ? cfg.piles*cfg.piecesPerPile : 0,ejected:false};
}

export function collectedPercent(state:RecoveryState) {
  return state.scrapCount ? Math.floor(100*(state.scrapCount-(state.scrap?.length ?? state.scrapCount))/state.scrapCount) : 100;
}

export function confirmEjection(state:RecoveryState) {
  if(state.scrapCount && collectedPercent(state)>=cfg.cleanupPercent)state.ejected=true;
}

export function recovered(state:RecoveryState) {
  return state.residents?.length===0 && (!state.scrapCount ||
    (state.ejected && collectedPercent(state)>=cfg.cleanupPercent));
}
