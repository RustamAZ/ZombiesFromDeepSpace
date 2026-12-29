import { Vector3, type Scene } from '@babylonjs/core';
import type { Point3 } from '../../data/profile/RunCheckpoint';
import { languageSettings } from '../../data/settings/LanguageSettings';
import type { SlidingDoor } from '../../entities/doors/SlidingDoor';
import type { ZombieActor } from '../../entities/enemies/ZombieActor';
import type { RoomLayout } from '../../levels/layout/RoomLayout';
import type { VoxelDebrisController } from '../../systems/destruction/VoxelDebrisController';
import { collectedPercent, confirmEjection, recovered, type RecoveryState } from '../../systems/moduleRecovery/ModuleRecovery';
import { recoveryConfig as cfg } from '../../systems/moduleRecovery/config';
import type { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import type { ZombiePopulation } from './ZombiePopulation';
import { restoreDebris } from './RestoreDebris';

export class RecoveryWorld {
  private residents?:ZombieActor[];
  private readonly doorIndex:number;
  private sinceSave=0;
  checkpointNeeded=false;

  constructor(readonly state:RecoveryState,private readonly scene:Scene,private readonly layout:RoomLayout,
    private readonly doors:readonly SlidingDoor[],private readonly grid:NavigationGrid,
    private readonly zombies:ZombiePopulation,private readonly debris:VoxelDebrisController) {
    const z=layout.center(state.kind).z-layout.radius(state.kind);
    this.doorIndex=doors.findIndex(d=>Math.abs(d.position.z-z)<.5);
    if(this.doorIndex<0)throw new Error('Missing module entrance '+state.kind);
  }

  private locations(count:number){
    const id=this.state.kind,center=this.layout.center(id),half=this.layout.radius(id);
    const start=center.add(new Vector3(0,0,-half+cfg.wallInsetMeters));
    const candidates:Vector3[]=[];
    const width=this.layout.level.rooms[id].halfWidth ?? half;
    for(let x=-width;x<width;x+=cfg.spacingMeters){
      for(let z=-half;z<half;z+=cfg.spacingMeters){
        const p=center.add(new Vector3(x,0,z));
        if(!this.layout.contains(id,p,cfg.wallInsetMeters))continue;
        const y=this.grid.groundHeight(p.x,p.z);
        if(y===undefined)continue;
        p.y=y;
        if(this.grid.passable(p,p))candidates.push(p);
      }
    }
    const spots:Vector3[]=[];
    while(spots.length<count && candidates.length){
      const p=candidates.splice(Math.floor(Math.random()*candidates.length),1)[0];
      if(this.grid.path(start,p,false).points.length)spots.push(p);
    }
    return spots;
  }

  private crowded(points:Point3[],x:number,z:number){
    return points.some(([a,,b])=>(x-a)**2+(z-b)**2<cfg.minSeparationMeters**2);
  }

  // Scatter on the reachable deck, including ramps, without clipping counters.
  private scatter(p:Vector3,points:Point3[],count:number){
    for(let attempt=0;attempt<48 && count>0;attempt++){
      const angle=Math.random()*2*Math.PI,radius=cfg.pileSpreadMeters*Math.sqrt(Math.random());
      const x=p.x+radius*Math.cos(angle),z=p.z+radius*Math.sin(angle);
      if(this.crowded(points,x,z))continue;
      const y=this.grid.groundHeight(x,z);
      if(y===undefined || !this.grid.passable(p,new Vector3(x,y,z)))continue;
      points.push([x,y,z]);
      count--;
    }
    return count;
  }

  private enter(){
    const s=this.state;
    if(s.residents){
      // Older saves put each group in a tight cross. Keep its area and collected count.
      const restored:Point3[]=[];
      for(const point of s.scrap ?? []){
        if(this.crowded(restored,point[0],point[2])){
          const origin=new Vector3(...point);
          // An old pile can straddle a fixture. A path starting inside the
          // fixture always fails, so scatter from a nearby clear chip instead.
          if(!this.grid.passable(origin,origin)){
            const neighbor=s.scrap?.find(([x,y,z])=>{
              if(Math.hypot(x-origin.x,z-origin.z)>cfg.pileSpreadMeters)return false;
              const p=new Vector3(x,y,z);
              return this.grid.passable(p,p);
            });
            if(neighbor)origin.set(...neighbor);
          }
          if(!this.scatter(origin,restored,1)){
            this.checkpointNeeded=true;
            continue;
          }
        }
        restored.push(point);
      }
      s.scrap=restored;
      this.residents=s.residents.map(r=>this.zombies.spawnResident(new Vector3(...r.position),r.hp));
    }else{
      const spots=this.locations(s.zombieCount+Math.ceil(s.scrapCount/cfg.piecesPerPile));
      this.residents=spots.splice(0,s.zombieCount).map(p=>this.zombies.spawnResident(p));
      s.zombieCount=this.residents.length;
      s.scrap=[];
      for(const p of spots)this.scatter(p,s.scrap,Math.min(cfg.piecesPerPile,s.scrapCount-s.scrap.length));
      // A pile beside a wall may have too little space. Try another reachable
      // patch for the missing pieces before recording the actual cleanup goal.
      if(s.scrap.length<s.scrapCount){
        for(const p of this.locations(spots.length)){
          this.scatter(p,s.scrap,Math.min(cfg.piecesPerPile,s.scrapCount-s.scrap.length));
          if(s.scrap.length===s.scrapCount)break;
        }
      }
      s.scrapCount=s.scrap.length;
      this.snapshot();
      this.checkpointNeeded=true;
    }
    restoreDebris(this.scene,this.debris,s.scrap ?? [],s);
  }

  // Opening the newly docked module for the first time starts its encounter.
  get pendingEntrance(){return this.residents ? undefined : this.doorIndex;}

  update(dt:number,feet:Vector3){
    const door=this.doors[this.doorIndex];
    if(!this.residents){
      if(!this.state.residents && door.state==='closed' && !door.isDamaged &&
        !this.layout.contains(this.state.kind,feet))return;
      this.enter();
    }
    if(this.residents!.some(z=>z.deathComplete)){
      this.residents=this.residents!.filter(z=>!z.deathComplete);
      this.checkpointNeeded=true;
      this.snapshot();
    }
    this.sinceSave+=dt;
    if(this.sinceSave>=cfg.saveIntervalSeconds){
      this.sinceSave=0;
      this.checkpointNeeded=true;
    }
  }

  snapshot(){
    if(!this.residents)return;
    this.state.residents=this.residents.filter(z=>z.state!=='dead').map(z=>({
      hp:z.remainingHp,position:[z.position.x,z.position.y,z.position.z] as Point3
    }));
  }
  ejected(){
    confirmEjection(this.state);
    this.checkpointNeeded=true;
  }
  get complete(){return this.residents?.length===0 && recovered(this.state);}
  clear(){this.debris.evictOwner(this.state);}

  hint(){
    const ru=languageSettings.language==='ru',s=this.state;
    if(!this.residents)return ru?'Модуль пристыкован! Открой дверь с красным индикатором в конце корабля.':
      'Docked! Open the door with the red light at the far end of the ship.';
    const goals:string[]=[];
    if(this.residents.length)goals.push((ru?'Убей зомби · ':'Kill zombies · ')+(s.zombieCount-this.residents.length)+'/'+s.zombieCount);
    if(s.scrapCount && !s.ejected){
      const percent=collectedPercent(s);
      goals.push(percent<cfg.cleanupPercent ? (ru?'Собери мусор · ':'Collect scrap · ')+percent+'/'+cfg.cleanupPercent+'%' :
        (ru?'Выгрузи мусор в шлюз и нажми «Сброс».':'Unload into the airlock and press Eject.'));
    }
    return goals.join(' · ');
  }
}
