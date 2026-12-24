import { type Scene, Vector3 } from '@babylonjs/core';
import { NavigationAgent } from '../../systems/navigation/NavigationAgent';
import type { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import type { PetState } from '../../systems/quests/QuestSystem';
import type { CargoCrate } from '../delivery/CargoCrate';
import { incubatorConfig, passengerConfig } from '../delivery/config';
import { petConfig as cfg } from './config';
import { PetVisual } from './PetVisual';

/** Decorative companion. Its navigation position always stays at deck level. */
export class ShipPet {
  readonly feet:Vector3;
  readonly grid:NavigationGrid;
  private readonly agent:NavigationAgent;
  private readonly visual:PetVisual;
  private readonly flying:boolean;
  private goal?:Vector3;
  private birth?:{crate:CargoCrate;to:Vector3;time:number};
  private retry=0;

  constructor(scene:Scene,private readonly state:PetState,deck:NavigationGrid){
    this.flying=state.color==='lime';
    this.grid=this.flying?deck.forFlight(cfg.bird.bottom,cfg.bird.top):deck;
    this.agent=new NavigationAgent(this.grid);
    this.feet=Vector3.FromArray(state.point);
    this.visual=new PetVisual(scene,this.flying);
    this.visual.root.position.copyFrom(this.feet);
    this.visual.update(0,0);
  }

  get visibilityRadius(){return this.flying?cfg.bird.radius:cfg.dino.radius;}
  get moving(){return !!this.goal;}
  get hatching(){return !!this.birth;}

  emerge(crate:CargoCrate,viewer:Vector3){
    const from=crate.feet;
    const facing=Math.atan2(viewer.x-from.x,viewer.z-from.z);
    const to=from.clone();
    for(const turn of [0,1,-1,2,-2,3,-3,4]){
      const angle=facing+turn*Math.PI/4;
      const x=from.x+cfg.exitMeters*Math.sin(angle),z=from.z+cfg.exitMeters*Math.cos(angle);
      const y=this.grid.groundHeight(x,z);
      if(y===undefined || Math.abs(y-from.y)>.25 || Math.hypot(viewer.x-x,viewer.z-z)<.7)continue;
      const point=new Vector3(x,y,z);
      if(!this.grid.passable(from,point))continue;
      to.copyFrom(point);
      break;
    }
    this.visual.root.rotation.y=facing;
    this.visual.root.setEnabled(false);
    this.birth={crate,to,time:0};
    // A checkpoint during the animation must restore the pet just outside the case.
    to.toArray(this.state.point);
  }

  private emergeStep(dt:number){
    const birth=this.birth!;
    const t=Math.min(1,(birth.time+=dt)/incubatorConfig.hatchSeconds);
    birth.crate.incubator!.hatch(t);
    const root=this.visual.root;
    const scale=Math.min(1,Math.max(0,(t-.26)/.37));
    const jump=Math.max(0,(t-.44)/.56);
    root.setEnabled(scale>0);
    root.scaling.setAll(scale);
    Vector3.LerpToRef(birth.crate.feet,birth.to,jump,this.feet);
    root.position.copyFrom(this.feet);
    const center=this.flying?cfg.bird.hover:.21;
    root.position.y+=(.55-center*scale)*(1-jump)+Math.sin(Math.PI*jump)*.32;
    this.visual.update(dt,jump>0 && t<1 ? dt*cfg.dino.speed : 0,t<1);
    if(t===1){
      birth.crate.dispose();
      this.birth=undefined;
    }
  }

  moveTo(point:Vector3){
    this.goal=point.clone();
    this.retry=0;
    this.agent.invalidate();
  }
  stop(){
    this.goal=undefined;
    this.agent.invalidate();
  }

  update(dt:number,running:boolean,visible:boolean){
    if(this.birth)return this.emergeStep(dt);
    const root=this.visual.root;
    const x=this.feet.x,z=this.feet.z;
    if(this.goal){
      const speed=(this.flying?cfg.bird:cfg.dino).speed*(running?passengerConfig.retreatSpeedMultiplier:1);
      const status=this.agent.move(this.feet,this.goal,speed,dt,false);
      if(status==='arrived' || Vector3.DistanceSquared(this.feet,this.goal)<passengerConfig.arrival**2)this.stop();
      else if(status==='blocked' && (this.retry-=dt)<=0){
        this.retry=passengerConfig.retrySeconds;
        this.agent.invalidate();
      }
    }
    const dx=this.feet.x-x,dz=this.feet.z-z;
    if(dx || dz){
      const angle=Math.atan2(dx,dz)-root.rotation.y;
      const limit=cfg.turnRadiansPerSecond*dt;
      root.rotation.y+=Math.max(-limit,Math.min(limit,Math.atan2(Math.sin(angle),Math.cos(angle))));
    }
    this.feet.toArray(this.state.point);
    root.position.copyFrom(this.feet);
    root.setEnabled(visible);
    if(visible)this.visual.update(dt,Math.hypot(dx,dz));
  }

  dispose(){
    this.birth?.crate.dispose();
    this.agent.invalidate();
    this.visual.dispose();
  }
}
