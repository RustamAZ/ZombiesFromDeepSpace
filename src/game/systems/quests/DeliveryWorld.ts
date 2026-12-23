import { type AssetContainer, type Ray, type Scene, Vector3 } from '@babylonjs/core';
import { languageSettings } from '../../data/settings/LanguageSettings';
import type { RunProfile } from '../../data/profile/RunProfile';
import type { CarrySlot } from '../../entities/carry/CarrySlot';
import { CargoCrate } from '../../entities/delivery/CargoCrate';
import { Passenger } from '../../entities/delivery/Passenger';
import { parcelConfig as box, passengerConfig as npc } from '../../entities/delivery/config';
import type { RoomVisibility } from '../rooms/RoomVisibility';
import { DeliveryDock } from '../../entities/deliveryDock/DeliveryDock';
import { dockConfig as port } from '../../entities/deliveryDock/config';
import type { ReactorRoomLayout } from '../../levels/layout/ReactorRoomLayout';
import type { Aiming } from '../interaction/Aiming';
import { findBoxDrop } from '../interaction/findBoxDrop';
import type { InteractionActions } from '../interaction/InteractionActions';
import type { NavigationGrid } from '../navigation/NavigationGrid';
import type { Delivery, QuestSystem } from './QuestSystem';
import { questConfig } from './config';

const label=(ru:string,en:string)=>languageSettings.language==='ru'?ru:en;

/** Binds one persisted manifest to the current scene. No scene objects survive a ship rebuild. */
export class DeliveryWorld {
  readonly dock: DeliveryDock;
  readonly targets: (Passenger|CargoCrate)[]=[];
  private phase?:Delivery['phase'];
  private passenger?:Passenger;
  private patrol=0;
  private wait=0;
  private notice?:[string,string];
  private timeout=0;
  private lastHealth=0;
  private previousSignal?:string;
  private transferred=0;
  get transferCount(){return this.transferred;}
  get passengerSpeech(){
    const speaker=this.passenger;
    const line=speaker?.speech;
    if(speaker && line)return {line,position:speaker.feet.add(new Vector3(0,speaker.visibilityHeight,0))};
  }
  requestOffer=false;
  checkpointNeeded=false;

  constructor(private readonly scene:Scene, room:ReactorRoomLayout, model:AssetContainer,
    private readonly grid:NavigationGrid, private readonly carry:CarrySlot, private readonly aiming:Aiming,
    private readonly wallet:RunProfile, private readonly quests:QuestSystem, private readonly visibility?:RoomVisibility) {
    this.dock=new DeliveryDock(scene,room,model,grid);
    if(quests.busy)this.dock.restoreDocked();
    this.sync();
  }

  private tell(ru:string,en:string){
    this.notice=[ru,en];
    this.timeout=questConfig.noticeSeconds;
  }

  sync(){
    const {signal,delivery:job}=this.quests.state;
    if(signal && signal!==this.previousSignal)
      this.tell('Поймал сигнал с планеты '+signal+'! Посмотри на карту.','Signal detected on '+signal+'! Check the map.');
    this.previousSignal=signal;
    if(!job){
      if(this.phase==='transit')this.tell('Маршрут изменён. Доставка отменена.','Route changed. Delivery cancelled.');
      this.clear();
    }else if(job.phase!==this.phase){
      this.notice=undefined;
      this.transferred=0;
      if(!this.targets.length)for(const [i,item] of job.items.entries()){
        if(job.kind==='passenger'){
          this.passenger=new Passenger(this.scene,item,this.grid,this.dock.yaw+Math.PI);
          this.targets.push(this.passenger);
        }else{
          // Re-space only untouched crates in older saves, never a player's placed cargo.
          if(!this.phase && job.phase==='boarding' && job.count>1 && !item.held){
            const oldSlot=this.dock.point(port.loadingDepth,(i-(job.count-1)/2)*.93,port.floor);
            if(oldSlot.equalsWithEpsilon(Vector3.FromArray(item.point),.001))
              this.loadingPoint(job,i).toArray(item.point);
          }
          const parcel=new CargoCrate(this.scene,item,this.dock.yaw);
          this.targets.push(parcel);
          if(item.held)this.carry.take(parcel);
        }
      }
      this.lastHealth=this.totalHealth();
      if(job.phase==='transit'){
        this.wait=npc.idleSeconds;
        if(this.phase==='boarding')this.passenger?.boarded();
      }
      if(job.phase==='unloading')this.tell('Встречающий челнок на подходе!','Receiving shuttle approaching!');
      if(this.passenger && job.phase!=='transit'){
        this.passenger.moveTo(this.dock.point(job.phase==='boarding'?-npc.patrol[0][0]:port.loadingDepth));
      }
    }
    this.phase=job?.phase;
  }

  private loadingPoint(job:Delivery,i:number){
    if(job.kind==='passenger')return this.dock.point(port.loadingDepth);
    // Two crates fit across the cabin. Centre the third in a row nearer the hatch.
    const front=job.count===3 && i===1;
    const x=Math.sign(i-(job.count-1)/2)*port.cargoSpacing/2;
    return this.dock.point(port.loadingDepth-(front ? port.cargoRowGap : 0),x,port.floor);
  }

  decide(accept:boolean){
    const job=this.quests.current;
    if(job?.phase!=='offer' || !this.dock.ready)return;
    if(accept)this.quests.accept(i=>this.loadingPoint(job,i).asArray() as [number,number,number]);
    else this.quests.cancel();
    this.sync();
    this.checkpointNeeded=true;
  }

  private nearest(aim:Ray){
    let best:CargoCrate|undefined, distance=box.pickupRange;
    for(const crate of this.targets){
      if(!(crate instanceof CargoCrate) || !crate.isAlive)continue;
      const d=Vector3.Distance(aim.origin,crate.eyes);
      if(d<distance && this.aiming.at(aim,crate.eyes,box.pickupRadius)){
        best=crate;
        distance=d;
      }
    }
    return best;
  }

  action(aim:Ray):InteractionActions|undefined{
    if(!this.phase)return;
    if(this.phase==='offer' && this.dock.ready && Vector3.Distance(aim.origin,this.dock.target)<port.interactionRange &&
       this.aiming.at(aim,this.dock.target,port.aimRadius))
      return {e:'station',eLabel:label('Связь с челноком','Contact shuttle'),ePosition:this.dock.target};
    if(this.carry.item instanceof CargoCrate)return {r:'drop'};
    if(this.carry.item)return;
    const parcel=this.nearest(aim);
    if(parcel)return {e:'station',eLabel:label('Взять груз','Pick up cargo'),ePosition:parcel.eyes};
  }

  interact(aim:Ray){
    if(this.action(aim)?.e!=='station')return false;
    if(this.phase==='offer')return this.requestOffer=true;
    const parcel=this.nearest(aim);
    return !!parcel && this.carry.take(parcel);
  }

  drop(feet:Vector3,aim:Ray,blocked:(p:Vector3)=>boolean){
    const item=this.carry.item;
    if(!(item instanceof CargoCrate))return false;
    const diagonalSquared=box.size**2+box.depth**2;
    const drop=findBoxDrop(this.scene,feet,aim.direction,{width:box.size,height:box.height,depth:box.depth},
      point=>blocked(point) || this.targets.some(t=>t!==item && Vector3.DistanceSquared(point,t.feet)<diagonalSquared));
    if(!drop)return false;
    this.carry.release();
    item.place(drop.floor,drop.yaw);
    return true;
  }

  private totalHealth(){
    let hp=0;
    for(const unit of this.targets)hp+=unit.item.hp;
    return hp;
  }

  update(dt:number,player:Vector3){
    this.timeout-=dt;
    const job=this.quests.current;
    if(job?.phase!==this.phase)this.sync();
    if(!job && this.dock.away)return;
    const loading=this.phase==='boarding', unloading=this.phase==='unloading';
    this.dock.update(dt,this.quests.busy,loading||unloading,player);
    if(!job || job.phase==='offer')return;
    if(this.targets.some(t=>!t.isAlive)){
      this.quests.cancel();
      this.sync();
      this.tell('Доставка провалена! Потеряли '+(job.kind==='cargo'?'груз.':'пассажира.'),
        'Delivery failed! Lost the '+job.kind+'.');
      this.checkpointNeeded=true;
      return;
    }
    const hp=this.totalHealth();
    if(job.kind==='cargo' && hp<this.lastHealth){
      this.tell('Зомби бьют груз! Защити ящики.','Zombies are attacking the cargo! Defend the crates.');
    }
    this.lastHealth=hp;
    if(this.carry.item instanceof CargoCrate)this.carry.item.carriedAt(player);
    if(this.passenger){
      if(job.phase==='transit' && !this.passenger.moving && (this.wait-=dt)<=0){
        this.wait=npc.idleSeconds;
        this.patrol=(this.patrol+1)%npc.patrol.length;
        const [inward,across]=npc.patrol[this.patrol];
        this.passenger.moveTo(this.dock.point(-inward,across));
      }
      this.passenger.update(dt,player,job.phase==='transit'||this.dock.open,
        this.visibility?.visible(this.passenger.feet,this.passenger.visibilityHeight) ?? true);
    }
    if(!this.dock.open || !(loading||unloading))return;
    this.transferred=0;
    for(const unit of this.targets){
      const depth=this.dock.depth(unit.feet);
      if(loading ? depth < -port.playerClearance : !unit.item.held && depth>port.collar+port.playerClearance)
        this.transferred++;
    }
    if(this.transferred!==job.count || this.dock.depth(player)>=-port.playerClearance)return;
    const reward=this.quests.finishTransfer();
    this.sync();
    if(reward!==undefined){
      this.wallet.addCoins(reward);
      this.tell('Доставка выполнена! +'+reward+' монет.','Delivery complete! +'+reward+' coins.');
    }
    this.checkpointNeeded=true;
  }

  hint(combat:boolean){
    const job=this.quests.current;
    if(job?.phase==='offer')return this.dock.ready
      ? label('Челнок пристыковался! Подойди к грузовому шлюзу с окном.','Shuttle docked! Approach the cargo hatch with the window.')
      : label('К грузовому шлюзу летит челнок!','Shuttle approaching the cargo hatch!');
    if(this.notice && this.timeout>0)return label(...this.notice);
    if(!job)return;
    if(job.phase==='transit'){
      if(combat)return;
      let hp=Infinity;
      for(const item of job.items)hp=Math.min(hp,item.hp);
      return label(job.kind==='cargo'?'Груз':'Пассажир',job.kind==='cargo'?'Cargo':'Passenger')+
        ' · '+hp+' HP · '+(job.hops?label('Выход ','Gate '):'')+job.target+' · +'+job.reward;
    }
    if(this.transferred===job.count)return label('Вернись на корабль, чтобы закрыть шлюз.','Return to the ship to close the hatch.');
    const loading=job.phase==='boarding';
    if(job.kind==='passenger')return loading?label('Пропусти пассажира на борт.','Let the passenger board.'):
      label('Пропусти пассажира в челнок.','Let the passenger leave.');
    return (loading?label('Перенеси груз на корабль','Bring cargo aboard'):label('Положи груз в челнок','Drop cargo in the shuttle'))+
      ' · '+this.transferred+'/'+job.count;
  }

  private clear(){
    if(this.carry.item instanceof CargoCrate)this.carry.release();
    for(const unit of this.targets)unit.dispose();
    this.targets.length=0;
    this.passenger=undefined;
  }
  dispose(){this.clear();this.dock.dispose();}
}
