import type { Turret } from '../entities/turrets/Turret';
import type { RoomLayout } from '../levels/layout/RoomLayout';
import { buildingConfig } from '../systems/building/config';
import { turretPanel,type RoomStatus } from './components/TurretPanel';
import { hudTexts } from '../data/localization/hudTexts';
import { languageSettings } from '../data/settings/LanguageSettings';

type State=RoomStatus['slots'][number];
const names:Record<string,RoomStatus['name']>={
  ammoStorage:'storage',greenhouse:'greenhouse',cryoStorage:'freezer',arcade:'arcade',canteen:'canteen'
};

export class TurretStatusHud {
  private readonly events=new AbortController();
  private readonly panel:ReturnType<typeof turretPanel>;
  private readonly groups=new Map<string,State[]>();
  private readonly assignments:{turret:Turret;slots:State[];index:number}[]=[];
  private t=hudTexts.ru;
  ammoNotice='';

  constructor(root:HTMLElement,private readonly turrets:readonly Turret[],private readonly layout:RoomLayout){
    const rooms=layout.entries.map(([id,room])=>{
      const count=layout.level.turretLimits?.[id] ?? buildingConfig.maxTurretsPerRoom;
      const slots=Array<State>(count).fill('vacant');
      this.groups.set(id,slots);
      const name:RoomStatus['name']=id==='core'?'reactor':names[room.module?.kind ?? ''] ?? 'byRoom';
      return {name,slots};
    });
    this.panel=turretPanel(rooms.filter(room=>room.slots.length),this.events.signal);
    root.append(this.panel.element);
    const unsubscribe=languageSettings.subscribe(code=>this.panel.translate(this.t=hudTexts[code]));
    this.events.signal.addEventListener('abort',unsubscribe);
  }

  update(){
    // Reassign only after placement or removal. Ammo changes keep the same DOM and scroll position.
    if(this.assignments.length!==this.turrets.length ||
      this.assignments.some((entry,i)=>entry.turret!==this.turrets[i])){
      this.assignments.length=0;
      for(const slots of this.groups.values())slots.fill('vacant');
      for(const turret of this.turrets){
        const slots=this.groups.get(this.layout.nearestRoomId(turret.position.x,turret.position.z))!;
        const index=slots.indexOf('vacant');
        if(index!==-1)slots[index]='ready';
        this.assignments.push({turret,slots,index});
      }
    }
    this.ammoNotice='';
    for(const [i,{turret,slots,index}] of this.assignments.entries()){
      if(index<0)continue;
      slots[index]=turret.isDestroyed?'lost':turret.infiniteAmmo?'ready':
        turret.ammo<=0?'empty':turret.ammo<=turret.maxAmmo*.5?'low':'ready';
      if(slots[index]==='empty' && !this.ammoNotice)
        this.ammoNotice=this.t.ammoNeeded(i+1);
    }
    this.panel.refresh(this.t);
  }

  dispose(){this.events.abort();this.panel.element.remove();}
}
