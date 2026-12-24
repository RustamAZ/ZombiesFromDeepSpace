import { Vector3 } from '@babylonjs/core';
import type { Passenger } from '../../entities/delivery/Passenger';
import { passengerConfig as cfg } from '../../entities/delivery/config';
import type { DeliveryDock } from '../../entities/deliveryDock/DeliveryDock';
import type { SlidingDoor } from '../../entities/doors/SlidingDoor';
import type { RoomLayout } from '../../levels/layout/RoomLayout';
import type { NavigationGrid } from '../navigation/NavigationGrid';

/** Ship rooms form a chain along +Z. Approach each door on its own deck before crossing it. */
export class PassengerPatrol {
  private destination?:Vector3;
  private crossing?:number;
  private idle=cfg.idleSeconds;
  private dockIndex=0;
  private combat=false;
  private retreating=false;
  private stalled=0;
  private readonly lastPosition:Vector3;

  constructor(private readonly passenger:Pick<Passenger,'feet'|'visibilityRadius'|'moving'|'moveTo'|'stop'>, private readonly dock:DeliveryDock,
    private readonly layout:RoomLayout, private readonly doors:readonly SlidingDoor[],
    private readonly grid:NavigationGrid, private readonly options?:{pauseSeconds:number;roamCore:boolean}){
    this.idle=options?.pauseSeconds ?? cfg.idleSeconds;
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

  private dockPoint(index:number){
    const [inward,across]=cfg.patrol[index];
    return this.dock.point(-inward,across);
  }

  private stroll(){
    if(!this.combat && (this.layout.entries.length>1 || this.options?.roamCore)){
      const current=this.layout.containingRoom(this.passenger.feet);
      const locked=this.layout.level.campaign?.recovery?.kind;
      const rooms=this.layout.entries.filter(([id])=>id!==locked &&
        (id!==current || (this.layout.entries.length===1 && this.options?.roamCore)));
      if(rooms.length){
        const [id,room]=rooms[Math.floor(Math.random()*rooms.length)];
        const radius=this.layout.radius(id), center=this.layout.center(id);
        for(let i=0;i<16;i++){
          const x=center.x+(2*Math.random()-1)*((room.halfWidth ?? radius)-cfg.roomInsetMeters);
          const z=center.z+(2*Math.random()-1)*(radius-cfg.roomInsetMeters);
          const y=this.grid.groundHeight(x,z);
          if(y===undefined || !this.layout.contains(id,{x,z},cfg.roomInsetMeters))continue;
          const point=new Vector3(x,y,z);
          if(this.grid.passable(point,point))return point;
        }
      }
    }
    this.dockIndex=(this.dockIndex+1)%cfg.patrol.length;
    return this.dockPoint(this.dockIndex);
  }

  update(dt:number,combat:boolean,unloading:boolean){
    if(!unloading && combat!==this.combat){
      this.combat=combat;
      this.retreating=combat;
      if(combat){
        this.dockIndex=0;
        this.travelTo(this.dockPoint(0));
      }
    }
    if(!this.passenger.moving){
      if(this.destination)this.nextLeg(this.destination);
      else if(!unloading){
        this.retreating=false;
        if((this.idle-=dt)<=0){
          this.idle=this.options?.pauseSeconds ?? cfg.idleSeconds;
          this.travelTo(this.stroll());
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
