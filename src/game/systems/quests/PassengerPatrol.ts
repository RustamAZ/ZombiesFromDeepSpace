import { Vector3 } from '@babylonjs/core';
import type { Passenger } from '../../entities/delivery/Passenger';
import { passengerConfig as cfg } from '../../entities/delivery/config';
import type { DeliveryDock } from '../../entities/deliveryDock/DeliveryDock';
import type { SlidingDoor } from '../../entities/doors/SlidingDoor';
import type { RoomLayout } from '../../levels/layout/RoomLayout';
import type { NavigationGrid } from '../navigation/NavigationGrid';

const stroll=cfg.stroll;
const offset=(radius:number)=>(Math.random()*2-1)*radius;

/** Ship rooms form a chain along +Z. Approach each door on its own deck before crossing it. */
export class PassengerPatrol {
  private destination?:Vector3;
  private crossing?:number;
  private idle:number;
  private localStopsLeft=0;
  private previousRoom?:string;
  private readonly recent:Vector3[]=[];
  private combat=false;
  private retreating=false;
  private stalled=0;
  private readonly lastPosition:Vector3;

  constructor(private readonly passenger:Pick<Passenger,'feet'|'visibilityRadius'|'moving'|'moveTo'|'stop'>, private readonly dock:DeliveryDock,
    private readonly layout:RoomLayout, private readonly doors:readonly SlidingDoor[],
    private readonly grid:NavigationGrid, private readonly pauseSeconds=cfg.idleSeconds){
    this.idle=this.pauseSeconds+offset(stroll.idleVariationSeconds);
    this.lastPosition=passenger.feet.clone();
  }

  wantsDoor(index:number){
    const door=this.doors[index], feet=this.passenger.feet;
    if(!door.inReach(feet))return false;
    // Keep the passage clear even when turning back or resuming a save inside it.
    const halfDepth=(door.config.voxelLayers+1)*door.config.voxelSize/2;
    return this.crossing===index || (Math.abs(feet.x-door.position.x)<door.width/2 &&
      Math.abs(feet.z-door.position.z)<halfDepth+this.passenger.visibilityRadius);
  }

  travelTo(point:Vector3){
    this.stalled=0;
    this.nextLeg(point);
  }

  private nextLeg(goal:Vector3){
    const from=this.passenger.feet;
    const direction=Math.sign(goal.z-from.z);
    this.crossing=undefined;
    let distance=Math.abs(goal.z-from.z);
    for(const [index,door] of this.doors.entries()){
      const ahead=(door.position.z-from.z)*direction;
      if(ahead>0 && ahead<distance){
        this.crossing=index;
        distance=ahead;
      }
    }
    if(this.crossing===undefined){
      this.destination=undefined;
      this.passenger.moveTo(goal);
      return;
    }
    this.destination=goal;
    const door=this.doors[this.crossing];
    const approach=distance>cfg.doorStepMeters+cfg.arrival && door.state==='closed';
    const step=door.position.clone();
    step.z+=direction*cfg.doorStepMeters*(approach?-1:1);
    this.passenger.moveTo(step);
  }

  private pickPoint(id:string){
    const center=this.layout.center(id), radius=this.layout.radius(id);
    const width=this.layout.level.rooms[id].halfWidth ?? radius;
    const spacing=this.combat ? stroll.dockMinStepMeters : stroll.minStepMeters;
    for(let i=0;i<stroll.attempts;i++){
      const point=this.combat
        ? this.dock.point(-cfg.dockInsetMeters+offset(stroll.dockDepthVariationMeters),offset(stroll.dockHalfWidthMeters))
        : new Vector3(center.x+offset(width-cfg.roomInsetMeters),0,center.z+offset(radius-cfg.roomInsetMeters));
      if(!this.layout.contains(id,point,this.combat ? 0 : cfg.roomInsetMeters))continue;
      const y=this.grid.groundHeight(point.x,point.z);
      if(y===undefined)continue;
      point.y=y;
      if(Vector3.DistanceSquared(point,this.passenger.feet)<spacing**2)continue;
      if(this.recent.some(p=>Vector3.DistanceSquared(point,p)<Math.min(spacing,stroll.revisitRadiusMeters)**2))continue;
      if(this.grid.passable(point,point))return point;
    }
  }

  private startStroll(){
    const feet=this.passenger.feet;
    const current=this.layout.nearestRoomId(feet.x,feet.z);
    const locked=this.layout.level.campaign?.recovery?.kind;
    let target=this.combat ? 'core' : current;
    if(!this.combat && (!this.localStopsLeft || current===locked)){
      const others=this.layout.entries.filter(([id])=>id!==locked && id!==current);
      if(others.length){
        // Reroll once to discourage backtracking without forcing a cycle on three-room ships.
        const choose=()=>others[Math.floor(Math.random()*others.length)][0];
        target=choose();
        if(others.length>1 && target===this.previousRoom)target=choose();
      }
    }
    const goal=this.pickPoint(target);
    if(!goal)return;
    if(!this.combat && target!==current){
      this.previousRoom=current;
      this.localStopsLeft=stroll.minLocalStops+
        Math.floor(Math.random()*(stroll.maxLocalStops-stroll.minLocalStops+1));
    }else if(this.localStopsLeft>0)this.localStopsLeft--;
    this.recent.push(feet.clone());
    if(this.recent.length>stroll.recentStops)this.recent.shift();
    this.travelTo(goal);
  }

  update(dt:number,combat:boolean,unloading:boolean){
    if(!unloading && combat!==this.combat){
      this.combat=combat;
      this.retreating=combat;
      this.localStopsLeft=0;
      this.previousRoom=undefined;
      this.recent.length=0;
      if(combat){
        this.idle=this.pauseSeconds+offset(stroll.idleVariationSeconds);
        this.travelTo(this.dock.point(-cfg.dockInsetMeters));
      }
    }
    if(!this.passenger.moving){
      if(this.destination)this.nextLeg(this.destination);
      else if(!unloading){
        this.retreating=false;
        if((this.idle-=dt)<=0){
          this.idle=this.pauseSeconds+offset(stroll.idleVariationSeconds);
          this.startStroll();
        }
      }
    }
    // A new barricade or a player standing on the chosen spot can interrupt a stroll.
    // A blocked return route must resume as soon as the passage clears.
    if(!unloading && this.passenger.moving){
      if(Vector3.DistanceSquared(this.passenger.feet,this.lastPosition)>cfg.arrival**2){
        this.lastPosition.copyFrom(this.passenger.feet);
        this.stalled=0;
      }else if((this.stalled+=dt)>=cfg.stuckSeconds &&
        (!this.retreating || this.layout.contains('core',this.passenger.feet))){
        this.passenger.stop();
        this.crossing=undefined;
        this.destination=undefined;
        this.idle=0;
      }
    }
    return this.retreating && !unloading;
  }
}
