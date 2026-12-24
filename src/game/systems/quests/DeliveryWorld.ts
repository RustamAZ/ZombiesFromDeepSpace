import { type AssetContainer, type Ray, type Scene, Vector3 } from '@babylonjs/core';
import { languageSettings } from '../../data/settings/LanguageSettings';
import type { RunProfile } from '../../data/profile/RunProfile';
import type { CarrySlot } from '../../entities/carry/CarrySlot';
import { CargoCrate } from '../../entities/delivery/CargoCrate';
import { Passenger } from '../../entities/delivery/Passenger';
import { ShipPet } from '../../entities/pets/ShipPet';
import { petConfig } from '../../entities/pets/config';
import { playerConfig } from '../../entities/player/config';
import { parcelConfig as box, passengerConfig as npc } from '../../entities/delivery/config';
import type { RoomVisibility } from '../rooms/RoomVisibility';
import { DeliveryDock } from '../../entities/deliveryDock/DeliveryDock';
import { dockConfig as port } from '../../entities/deliveryDock/config';
import type { RoomLayout } from '../../levels/layout/RoomLayout';
import type { SlidingDoor } from '../../entities/doors/SlidingDoor';
import { PassengerPatrol } from './PassengerPatrol';
import type { Aiming } from '../interaction/Aiming';
import { findBoxDrop } from '../interaction/findBoxDrop';
import type { InteractionActions } from '../interaction/InteractionActions';
import type { NavigationGrid } from '../navigation/NavigationGrid';
import type { Delivery, PetState, QuestSystem } from './QuestSystem';
import { questConfig } from './config';
import { BarrelAmbush, type SpawnAmbusher } from './BarrelAmbush';

const label=(ru:string,en:string)=>languageSettings.language==='ru'?ru:en;

/** Binds one persisted manifest to the current scene. No scene objects survive a ship rebuild. */
export class DeliveryWorld {
  readonly dock: DeliveryDock;
  readonly targets: (Passenger|CargoCrate)[]=[];
  private readonly keepsakes:CargoCrate[]=[];
  private phase?:Delivery['phase'];
  private passenger?:Passenger;
  private ambush?:BarrelAmbush;
  private patrol?:PassengerPatrol;
  private pet?:ShipPet;
  private petPatrol?:PassengerPatrol;
  wantsDoor(index:number){
    return !!(this.patrol?.wantsDoor(index) || this.petPatrol?.wantsDoor(index));
  }
  private notice?:[string,string];
  private timeout=0;
  private lastHealth=0;
  private previousSignal?:string;
  private transferred=0;
  get transferCount(){return this.transferred;}

  appendMovementBlockers(blockers: { position: Vector3; radius: number }[], playerFeet: Vector3) {
    for (const unit of this.targets) {
      if (unit instanceof Passenger || unit.item.incubator) this.addBlocker(unit, playerFeet, blockers);
    }
    for (const crate of this.keepsakes) this.addBlocker(crate, playerFeet, blockers);
  }

  private addBlocker(unit: Passenger | CargoCrate, playerFeet: Vector3, blockers: { position: Vector3; radius: number }[]) {
    if (!unit.isAlive || unit.item.held) return;
    if (playerFeet.y >= unit.feet.y + unit.visibilityHeight || playerFeet.y + playerConfig.bodyHeight <= unit.feet.y) return;
    blockers.push(unit.movementBlocker);
  }

  get passengerSpeech(){
    const speaker=this.passenger;
    const line=speaker?.speech;
    if(speaker && line)return {line,glyphs:speaker.glyphs,position:speaker.feet.add(new Vector3(0,speaker.visibilityHeight,0))};
  }
  requestOffer=false;
  checkpointNeeded=false;

  constructor(private readonly scene:Scene, private readonly layout:RoomLayout,
    private readonly doors:readonly SlidingDoor[], model:AssetContainer,
    private readonly grid:NavigationGrid, private readonly carry:CarrySlot, private readonly aiming:Aiming,
    private readonly wallet:RunProfile, private readonly quests:QuestSystem,
    private readonly spawn:SpawnAmbusher, private readonly canAmbush:(player:Vector3)=>boolean,
    private readonly visibility?:RoomVisibility) {
    this.dock=new DeliveryDock(scene,layout.reactor!,model,grid);
    for(const item of quests.state.incubators ?? []){
      const crate=new CargoCrate(scene,item,this.dock.yaw);
      this.keepIncubator(crate);
      if(item.held)this.carry.take(crate);
    }
    if(quests.state.pet)this.createPet(quests.state.pet);
    if(quests.needsShuttle)this.dock.restoreDocked();
    this.sync();
  }

  private keepIncubator(crate:CargoCrate){
    crate.startIncubation();
    this.keepsakes.push(crate);
  }

  private activateOnBoard(crate:CargoCrate){
    if(this.quests.canHatchOnBoard(crate.item) && this.dock.depth(crate.feet)<-port.playerClearance)
      crate.startIncubation();
  }

  private createPet(state:PetState){
    const pet=this.pet=new ShipPet(this.scene,state,this.grid);
    this.petPatrol=new PassengerPatrol(pet,this.dock,this.layout,this.doors,pet.grid,
      {pauseSeconds:petConfig.pauseSeconds,roamCore:true});
    return pet;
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
        if(job.kind==='passenger' || (job.kind==='alien' && i===0)){
          this.passenger=new Passenger(this.scene,item,this.grid,this.dock.yaw+Math.PI);
          this.patrol=new PassengerPatrol(this.passenger,this.dock,this.layout,this.doors,this.grid);
          this.targets.push(this.passenger);
        }else{
          // Re-space only untouched crates in older saves, never a player's placed cargo.
          if(job.kind==='cargo' && !this.phase && job.phase==='boarding' && job.count>1 && !item.held){
            const oldSlot=this.dock.point(port.loadingDepth,(i-(job.count-1)/2)*.93,port.floor);
            if(oldSlot.equalsWithEpsilon(Vector3.FromArray(item.point),.001))
              this.loadingPoint(job,i).toArray(item.point);
          }
          const parcel=new CargoCrate(this.scene,item,this.dock.yaw);
          this.targets.push(parcel);
          if(item.incubator)this.activateOnBoard(parcel);
          if(item.held)this.carry.take(parcel);
        }
      }
      this.lastHealth=this.totalHealth();
      if(job.phase==='transit' && this.phase==='boarding')this.passenger?.boarded();
      if(job.phase==='unloading')this.tell('Встречающий челнок на подходе!','Receiving shuttle approaching!');
      if(job.phase==='boarding')this.passenger?.moveTo(this.dock.point(-npc.patrol[0][0]));
      if(job.phase==='unloading')this.patrol?.travelTo(this.dock.point(port.loadingDepth));
    }
    this.phase=job?.phase;
  }

  private loadingPoint(job:Delivery,i:number){
    if(job.kind==='passenger')return this.dock.point(port.loadingDepth);
    if(job.kind==='alien')return this.dock.point(port.loadingDepth,(i-.5)*port.passengerCaseSpacing,port.floor);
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
    for(const crate of [...this.targets,...this.keepsakes]){
      if(!(crate instanceof CargoCrate) || !crate.isAlive)continue;
      const d=Vector3.Distance(aim.origin,crate.eyes);
      if(d<distance && this.aiming.at(aim,crate.eyes,box.pickupRadius)){
        best=crate;
        distance=d;
      }
    }
    return best;
  }

  private aimingAtEgg(parcel:CargoCrate,aim:Ray){
    if(!parcel.readyToHatch || this.quests.state.pet)return false;
    // Keep the bottom console available for picking the case up.
    const horizontal=Math.hypot(aim.direction.x,aim.direction.z);
    const distance=Math.hypot(parcel.feet.x-aim.origin.x,parcel.feet.z-aim.origin.z);
    return horizontal<.001 || aim.origin.y+aim.direction.y*distance/horizontal>parcel.feet.y+parcel.visibilityHeight*.24;
  }

  action(aim:Ray):InteractionActions|undefined{
    if(!this.phase && !this.keepsakes.length)return;
    if(this.phase==='offer' && this.dock.ready && Vector3.Distance(aim.origin,this.dock.target)<port.interactionRange &&
       this.aiming.at(aim,this.dock.target,port.aimRadius))
      return {e:'station',eLabel:label('Связь с челноком','Contact shuttle'),ePosition:this.dock.target};
    if(this.carry.item instanceof CargoCrate)return {r:'drop'};
    if(this.carry.item)return;
    const parcel=this.nearest(aim);
    if(parcel && this.aimingAtEgg(parcel,aim))
      return {e:'station',eLabel:label('Выпустить питомца','Hatch pet'),ePosition:parcel.eyes};
    if(parcel)return {e:'station',eLabel:parcel.item.incubator?label('Взять инкубатор','Pick up incubator'):
      parcel.barrel?label('Взять бочку','Pick up barrel'):label('Взять груз','Pick up cargo'),ePosition:parcel.eyes};
  }

  interact(aim:Ray){
    const action=this.action(aim);
    if(action?.e!=='station')return false;
    if(action.ePosition===this.dock.target)return this.requestOffer=true;
    const parcel=this.nearest(aim);
    if(parcel && this.aimingAtEgg(parcel,aim)){
      const state=this.quests.hatch(parcel.item);
      if(!state)return false;
      const active=this.targets.indexOf(parcel);
      if(active>=0){
        this.targets.splice(active,1);
        this.lastHealth=this.totalHealth();
      }else this.keepsakes.splice(this.keepsakes.indexOf(parcel),1);
      this.createPet(state).emerge(parcel,aim.origin);
      this.checkpointNeeded=true;
      return true;
    }
    if(!parcel || !this.carry.take(parcel))return false;
    if(parcel.item.incubator)this.checkpointNeeded=true;
    return true;
  }

  drop(feet:Vector3,aim:Ray,blocked:(p:Vector3)=>boolean){
    return this.placeCargo(feet,aim.direction,blocked);
  }

  private placeCargo(feet:Vector3,direction:Vector3,blocked:(p:Vector3)=>boolean){
    const item=this.carry.item;
    if(!(item instanceof CargoCrate))return false;
    const width=item.visibilityRadius*2,depth=item.barrel || item.item.incubator?width:box.depth;
    const spacingSquared=item.barrel?width**2:width**2+depth**2;
    const nearby=[...this.targets,...this.keepsakes];
    const drop=findBoxDrop(this.scene,feet,direction,{width,height:item.visibilityHeight,depth},
      point=>blocked(point) || (!!item.item.incubator && this.dock.depth(point)>-port.playerClearance) ||
        nearby.some(t=>t!==item && Vector3.DistanceSquared(point,t.feet)<spacingSquared));
    if(!drop)return false;
    this.carry.release();
    item.place(drop.floor,drop.yaw);
    if(item.item.incubator){
      this.activateOnBoard(item);
      this.checkpointNeeded=true;
    }
    return true;
  }

  private totalHealth(){
    let hp=0;
    for(const unit of this.targets)hp+=unit.item.hp;
    return hp;
  }

  update(dt:number,player:Vector3,combat=false){
    this.timeout-=dt;
    const job=this.quests.current;
    if(job?.phase!==this.phase)this.sync();
    if(this.carry.item instanceof CargoCrate)this.carry.item.carriedAt(player);
    for(const crate of this.keepsakes)crate.updateIncubator(dt);
    if(job?.kind==='alien'){
      const crate=this.targets[1];
      if(crate instanceof CargoCrate)crate.updateIncubator(dt);
    }
    if(this.pet && this.petPatrol){
      const running=!this.pet.hatching && this.petPatrol.update(dt,combat,false);
      this.pet.update(dt,running,this.visibility?.visible(this.pet.feet,petConfig.bird.top) ?? true);
    }
    if(!job && this.dock.away)return;
    const loading=this.phase==='boarding', unloading=this.phase==='unloading';
    this.dock.update(dt,this.quests.needsShuttle,loading||unloading,player);
    if(!job || job.phase==='offer')return;
    if(job.kind==='barrels' && job.crossedSystem){
      const ready=this.canAmbush(player);
      if(ready && !this.ambush && this.targets.every(t=>t.isAlive) && this.quests.startAmbush()){
        const traps=this.targets.filter((t):t is CargoCrate=>t instanceof CargoCrate && t.item.barrel==='zombie');
        // Enemy targeting keeps a reference to this array.
        for(const trap of traps)this.targets.splice(this.targets.indexOf(trap),1);
        this.lastHealth=this.totalHealth();
        this.ambush=new BarrelAmbush(traps,this.spawn);
      }
      if(this.ambush){
        const held=this.carry.item;
        if(held instanceof CargoCrate && held.item.barrel==='zombie'){
          // A barrel picked up again in transit must leave the hand before the burst.
          if(!ready || !this.placeCargo(player,this.dock.target.subtract(player),p=>this.dock.depth(p)>-held.visibilityRadius))return;
        }
        if(!this.ambush.update(dt,player,ready))return;
        this.ambush.dispose();
        this.ambush=undefined;
        this.quests.finishAmbush();
        this.checkpointNeeded=true;
        if(!this.quests.current){
          this.sync();
          const signal=this.quests.state.signal;
          if(signal)this.tell('Груз потерян. Новый сигнал с планеты '+signal+'! Проверь карту.',
            'Cargo lost. New signal from '+signal+'! Check the map.');
          else this.tell('Отбились, но потеряли груз.','All clear, but we lost the cargo.');
          return;
        }
        this.tell('Отбились! Доставь оставшийся груз.','All clear! Deliver the remaining cargo.');
      }
    }
    const lost=this.targets.find(t=>!t.isAlive);
    if(lost){
      this.quests.cancel();
      this.sync();
      this.tell('Доставка провалена! Потеряли '+(lost instanceof Passenger?'пассажира.':'груз.'),
        'Delivery failed! Lost the '+(lost instanceof Passenger?'passenger':'cargo')+'.');
      this.checkpointNeeded=true;
      return;
    }
    const hp=this.totalHealth();
    if(job.kind!=='passenger' && hp<this.lastHealth && this.passenger?.speech!=='passengerHelp'){
      this.tell('Зомби бьют груз! Защити его.','Zombies are attacking the cargo! Defend it.');
    }
    this.lastHealth=hp;
    if(this.passenger){
      const running=!loading && this.patrol?.update(dt,combat,unloading);
      // The passenger may already be aboard while the incubator is still in the shuttle.
      if(job.kind==='alien')this.passenger.setGreeting(loading && this.dock.depth(this.passenger.feet)>=-port.playerClearance);
      this.passenger.update(dt,player,job.phase==='transit'||this.dock.open,
        this.visibility?.visible(this.passenger.feet,this.passenger.visibilityHeight) ?? true,running);
    }
    if(!this.dock.open || !(loading||unloading))return;
    this.transferred=0;
    const leaveCase=unloading && job.kind==='alien' && !!job.items[1];
    for(const unit of this.targets){
      if(leaveCase && unit.item.incubator)continue;
      const depth=this.dock.depth(unit.feet);
      const clearance=job.kind==='barrels'?unit.visibilityRadius:port.playerClearance;
      if(loading ? depth < -clearance && (job.kind!=='barrels' || !unit.item.held) : !unit.item.held && depth>port.collar+clearance)
        this.transferred++;
    }
    if(this.transferred!==(leaveCase?1:job.count) || this.dock.depth(player)>=-port.playerClearance)return;
    const reward=this.quests.finishTransfer();
    if(leaveCase){
      // Keep the live mesh and any active hand binding, but remove it from enemy targeting.
      const crate=this.targets.find((t):t is CargoCrate=>t instanceof CargoCrate && !!t.item.incubator)!;
      this.targets.splice(this.targets.indexOf(crate),1);
      this.keepIncubator(crate);
    }
    this.sync();
    if(reward!==undefined)this.pay(reward,leaveCase);
    this.checkpointNeeded=true;
  }

  private pay(reward:number,forgottenCase=false){
    this.wallet.addCoins(reward);
    if(forgottenCase)return this.tell('Кажется, предыдущий инопланетянин забыл свою посылку. Интересно, что там?',
      'Looks like our alien passenger left a package behind. I wonder what’s inside?');
    this.tell('Доставка выполнена! +'+reward+' монет.','Delivery complete! +'+reward+' coins.');
  }

  hint(combat:boolean){
    const job=this.quests.current;
    if(this.ambush){
      if(this.carry.item instanceof CargoCrate && this.carry.item.item.barrel==='zombie')
        return label('Бочка трясётся! Поставь её на пол в реакторной.','The barrel is shaking! Set it down in the reactor room.');
      return label('Засада! Уничтожь зомби из бочек.','Ambush! Defeat the zombies from the barrels.');
    }
    if(job?.phase==='offer')return this.dock.ready
      ? label('Челнок пристыковался! Подойди к грузовому шлюзу с окном.','Shuttle docked! Approach the cargo hatch with the window.')
      : label('К грузовому шлюзу летит челнок!','Shuttle approaching the cargo hatch!');
    if(this.notice && this.timeout>0)return label(...this.notice);
    if(!job)return;
    if(job.phase==='transit'){
      if(combat)return;
      let condition='';
      if(job.kind==='cargo' || job.kind==='barrels'){
        let hp=Infinity;
        for(const item of job.items)hp=Math.min(hp,item.hp);
        condition=' · '+hp+' HP';
      }
      const name=job.kind==='alien'?label('Пришелец и инкубатор','Alien and incubator'):
        job.kind==='passenger'?label('Пассажир','Passenger'):label('Груз','Cargo');
      return name+condition+' · '+(job.hops?label('Выход ','Gate '):'')+job.target+' · +'+job.reward;
    }
    if(this.transferred===(job.kind==='alien' && job.phase==='unloading'?1:job.count))
      return label('Вернись на корабль, чтобы закрыть шлюз.','Return to the ship to close the hatch.');
    const loading=job.phase==='boarding';
    if(job.kind==='alien')return loading?label('Впусти пришельца и забери его инкубатор.','Let the alien board and bring the incubator aboard.'):
      label('Пропусти пришельца в челнок.','Let the alien return to the shuttle.');
    if(job.kind==='barrels')return (loading?label('Поставь бочки на пол корабля','Set barrels down on board'):
      label('Поставь бочки в челнок','Place barrels in the shuttle'))+' · '+this.transferred+'/'+job.count;
    if(job.kind==='passenger')return loading?label('Пропусти пассажира на борт.','Let the passenger board.'):
      label('Пропусти пассажира в челнок.','Let the passenger leave.');
    return (loading?label('Перенеси груз на корабль','Bring cargo aboard'):label('Положи груз в челнок','Drop cargo in the shuttle'))+
      ' · '+this.transferred+'/'+job.count;
  }

  private clear(){
    if(this.pet && !this.quests.state.pet){
      this.pet.dispose();
      this.pet=undefined;
      this.petPatrol=undefined;
    }
    this.ambush?.dispose();
    this.ambush=undefined;
    if(this.carry.item instanceof CargoCrate && this.targets.includes(this.carry.item))this.carry.release();
    for(const unit of this.targets)unit.dispose();
    this.targets.length=0;
    this.passenger=undefined;
    this.patrol=undefined;
  }
  dispose(){
    this.clear();
    if(this.carry.item instanceof CargoCrate)this.carry.release();
    for(const crate of this.keepsakes)crate.dispose();
    this.keepsakes.length=0;
    this.pet?.dispose();
    this.dock.dispose();
  }
}
