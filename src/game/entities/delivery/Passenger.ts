import { type Scene, Vector3 } from '@babylonjs/core';
import { NavigationAgent } from '../../systems/navigation/NavigationAgent';
import type { NavigationGrid } from '../../systems/navigation/NavigationGrid';
import type { ManifestItem } from '../../systems/quests/QuestSystem';
import { DeliveryTarget } from './DeliveryTarget';
import { AstronautVisual } from './variants/astronaut/AstronautVisual';
import { SnailVisual } from './variants/snail/SnailVisual';
import { passengerConfig as cfg, snailConfig } from './config';

export class Passenger extends DeliveryTarget {
  private readonly agent;
  private readonly visual:AstronautVisual | SnailVisual;
  private readonly speed:number;
  private goal?:Vector3;
  private side=0;
  private retry=0;
  private line?:'passengerThanks'|'passengerHelp';
  private speechLeft=0;

  constructor(scene:Scene,item:ManifestItem,private readonly grid:NavigationGrid,yaw=0){
    const snail=item.passengerStyle==='snail';
    const {width,height,speed}=snail ? snailConfig : cfg;
    const visual=new (snail ? SnailVisual : AstronautVisual)(scene,item.appearanceSeed ?? 0);
    super(visual.mesh,item,width/2,height);
    this.speed=speed;
    this.visual=visual;
    this.mesh.rotation.y=yaw;
    this.agent=new NavigationAgent(grid);
  }
  moveTo(point:Vector3){
    this.goal=point.clone();
    this.agent.invalidate();
    this.side=this.retry=0;
  }
  get moving(){return !!this.goal;}
  get speech(){return this.isAlive && this.speechLeft>0 ? this.line : undefined;}

  boarded(){
    this.line='passengerThanks';
    this.speechLeft=cfg.speechSeconds;
  }

  override takeDamage(amount:number){
    super.takeDamage(amount);
    if(this.isAlive && amount>0){
      this.line='passengerHelp';
      this.speechLeft=cfg.speechSeconds;
    }
  }

  update(dt:number,player:Vector3,canMove:boolean,visible=true){
    if(this.speechLeft>0)this.speechLeft-=dt;
    if(!this.isAlive)return;
    if(!canMove || !this.goal){
      this.visual.update(dt,0,visible);
      return;
    }
    const past=this.feet.clone();
    const status=this.agent.move(this.feet,this.goal,this.speed,dt,false,(from,direct)=>{
      const radial=from.subtract(player);
      radial.y=0;
      const offset=direct.subtract(player);
      offset.y=0;
      if(offset.length()>=cfg.playerClearance || offset.lengthSquared()>=radial.lengthSquared()){
        this.side=0;
        return direct;
      }
      // Slide around the player without making a moving obstacle dirty the shared path graph.
      const tangent=new Vector3(-radial.z,0,radial.x).normalize();
      const side=this.side || (Vector3.Dot(tangent,direct.subtract(from))<0?-1:1);
      for(const sign of [side,-side]){
        const next=from.add(tangent.scale(sign*this.speed*dt));
        if(this.grid.passable(from,next)){
          this.side=sign;
          return next;
        }
      }
      return undefined;
    });
    if(Vector3.DistanceSquared(this.feet,this.goal)<cfg.arrival**2)this.goal=undefined;
    else if(status==='blocked' && (this.retry-=dt)<=0){this.retry=cfg.retrySeconds;this.agent.invalidate();}
    const delta=this.feet.subtract(past);
    if(delta.lengthSquared()>1e-8)this.mesh.rotation.y=Math.atan2(delta.x,delta.z);
    this.sync();
    this.visual.update(dt,Math.hypot(delta.x,delta.z),visible);
  }
  override dispose(){this.agent.invalidate();super.dispose();}
}
