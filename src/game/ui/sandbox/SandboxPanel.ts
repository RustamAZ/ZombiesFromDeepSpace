import type { SandboxController, TurretAction } from '../../levels/sandbox/SandboxController';
import { sandboxLimits } from '../../levels/sandbox/editorConfig';
import { roomKinds, type RoomKind, attacks, baseAttacks, scenarios, enemyKinds } from '../../systems/contracts/config';
import { packStarts } from '../../systems/contracts/packs';
import { economyLabel, threatLabel, attackLabel } from '../navigation/attackLabels';
import { armyBriefing, patternTitle } from '../navigation/armyLabels';
import { GalaxyMap } from '../navigation/GalaxyMap';
import { GalaxyTravel } from '../../systems/galaxy/GalaxyTravel';
import { galaxyConfig } from '../../systems/galaxy/config';
import { forecast, type Budget } from '../../systems/economy/PlanetEconomy';
import { roomNames } from '../navigation/CampaignDialogs';
import { languageSettings } from '../../data/settings/LanguageSettings';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import './sandbox.css';

const t=(ru:string,en:string)=>languageSettings.language==='ru'?ru:en;
const name=(id:string)=>id==='core'?t('Ядро','Core'):roomNames[languageSettings.language][id as RoomKind];
const foes=()=>({Zombie:t('Обычные','Zombies'),ChefZombie:t('Повара','Chefs'),
  FlyZombie:t('Летуны','Flyers'),TankZombie:t('Танки','Tanks'),bosses:t('Из них боссы','Bosses included')});

export class SandboxPanel {
  private readonly root=document.createElement('div');
  private readonly events=new AbortController();
  private actions=new Map<string,()=>void>();
  private tab='wave';
  private room='core';
  private order:RoomKind[]=[];
  private touched=false;
  private preview?:GalaxyMap;
  get isOpen(){return this.root.classList.contains('expanded');}
  get editingRoom(){return this.isOpen && this.c.canEdit && this.tab==='defense'?this.room:undefined;}

  constructor(private readonly c:SandboxController,private readonly pause:()=>void,
    private readonly resume:(touch:boolean)=>Promise<void>,private readonly menu:()=>void,
    canToggle:()=>boolean){
    this.root.className='sb-panel';
    document.querySelector('#workshop')!.append(this.root);
    this.order=[...c.run.modules];
    this.root.onpointerdown=e=>{this.touched=e.pointerType==='touch';};
    this.root.onclick=e=>{
      const button=(e.target as Element).closest('button');
      if(!button || button.disabled)return;
      this.actions.get(button.dataset.cmd!)?.();
    };
    this.root.oninput=e=>{
      const el=e.target as HTMLInputElement;
      if(el.type==='range')el.nextElementSibling!.textContent=el.value;
      if(el.type==='number')this.actions.get(el.dataset.cmd!)?.();
    };
    this.root.onchange=e=>{
      const el=e.target as HTMLInputElement;
      if(el.type!=='range')return;
      const slot=c.slots.filter(cell=>cell.roomId===this.room)[Number(el.dataset.slot)];
      c.turret(slot,el.dataset.stat==='hp'?'hp':'ammo',el.valueAsNumber);
      this.render(true);
    };
    window.addEventListener('keydown',e=>{
      if(!canToggle() || e.repeat || e.code!=='Tab')return;
      e.preventDefault();
      if(this.isOpen){this.touched=false;if(!this.c.run.report)void this.close();}
      else this.open();
    },{signal:this.events.signal});
    if(c.active)this.hide();
    else this.open();
  }
  dispose(){this.preview?.dispose();this.events.abort();this.actions.clear();this.root.remove();}
  open(){
    this.root.classList.add('expanded');
    this.pause();
    this.render();
  }
  hide(){
    this.root.classList.remove('expanded');
    this.render();
  }
  private async close(){
    this.hide();
    try{await this.resume(this.touched);}
    catch{if(!this.events.signal.aborted)this.open();}
  }
  private button(id:string,label:string,fn:()=>void,cls='',disabled=false){
    this.actions.set(id,fn);
    return `<button type="button" class="${cls}" data-cmd="${id}" ${disabled?'disabled':''}>${label}</button>`;
  }
  private edit(id:string,label:string,fn:()=>void,cls='',disabled=false){
    return this.button(id,label,()=>{fn();this.render(true);},cls,disabled);
  }
  private row(label:string,controls:string){
    return `<div class="sb-row"><span>${label}</span><div>${controls}</div></div>`;
  }
  private field(id:string,label:string,value:number,set:(n:number)=>void,min=0,max=80,step=1){
    const clamp=(n:number)=>Math.min(max,Math.max(min,Number((Math.round(n/step)*step).toFixed(2))));
    this.actions.set(id,()=>{
      const el=this.root.querySelector<HTMLInputElement>(`input[data-cmd="${id}"]`)!;
      set(el.value===''?NaN:el.valueAsNumber);
      if(this.tab!=='economy')this.c.run.saveWave();
      this.validation();
    });
    const delta=(amount:number)=>{
      const n=this.root.querySelector<HTMLInputElement>('input[data-cmd="'+id+'"]')!.valueAsNumber;
      set(clamp((Number.isFinite(n)?n:min)+amount));
      if(this.tab!=='economy')this.c.run.saveWave();
    };
    return this.row(label,this.edit(id+'-','−',()=>delta(-step))+
      `<input type="number" aria-label="${label}" data-cmd="${id}" min="${min}" max="${max}" step="${step}" value="${Number.isFinite(value)?value:''}">`+
      this.edit(id+'+','+',()=>delta(step)));
  }
  private validation(){
    const run=this.c.run;
    const output=this.root.querySelector<HTMLElement>('.sb-forecast');
    if(output)output.innerHTML=this.root.querySelector('.sb-scroll input:invalid')?
      t('Проверь параметры','Check the inputs'):this.forecast();
    const times=this.root.querySelector<HTMLElement>('.sb-times');
    if(times)times.textContent=run.valid?
      t('По плану, с · ','Planned, s · ')+packStarts(run.packs).join(' / '):'';
    const total=this.root.querySelector<HTMLElement>('.sb-total');
    if(total)total.textContent=run.valid?t('Всего врагов','Enemies')+'  '+run.total+' / '+sandboxLimits.enemies:
      t('Проверь числа и количество боссов','Check values and boss count');
    const start=this.root.querySelector<HTMLButtonElement>('[data-cmd=start]');
    if(start)start.disabled=!this.c.canStart;
    const wave=this.root.querySelector<HTMLElement>('[data-cmd="wave'+(run.number-1)+'"]');
    if(wave)wave.classList.toggle('modified',run.hasDraft(run.number));
    const note=this.root.querySelector<HTMLElement>('.sb-save');
    if(note)note.textContent=run.sessionOnly?t('Только на время сессии','Session only'):
      run.hasDraft(run.number)?t('Сохранено в браузере','Saved in browser'):t('Базовая волна','Default wave');
  }
  private forecast(){
    const run=this.c.run,waves=run.budgets,b=run.budget;
    if(!waves)return t('Исправь состав волн сценария','Fix invalid scenario waves');
    if(!Object.values(b).every(Number.isFinite))return t('Заполни все поля','Fill in all fields');
    const f=forecast(waves,b);
    const net=(v:number)=>`<strong class="${v<0?'loss':'gain'}">${v>0?'+':''}${v.toFixed(1)}</strong>`;
    const headers=['№',t('Попад.','Hits'),t('БК','Ammo'),t('Ящ.','Boxes'),t('Ср. $','Avg. $'),'±'];
    return this.row(t('Итог с наградой','Net incl. reward'),net(f.net))+
      this.row(t('Резерв при среднем дропе','Reserve at average drops'),'<strong>'+f.reserve+'</strong>')+
      '<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
      f.rows.map((r,i)=>`<tr class="${run.number===i+1?'current':''}"><td>${i+1}</td><td>${r.hits}</td><td>${r.shots}</td><td>${r.boxes}</td><td>${r.coins}</td><td>${net(r.net)}</td></tr>`).join('')+
      '</tbody></table>'+
      this.row(t('Ящиков / расход БК','Boxes / ammo used'),f.crates+' / '+f.ammo)+
      this.row(t('Средняя добыча + награда','Avg. drops + reward'),f.income+' + '+b.reward)+
      this.row(t('Патроны + ремонт','Ammo + repairs'),f.ammoCost.toFixed(1)+' + '+b.repairs);
  }
  private economy(){
    const run=this.c.run,ru=languageSettings.language==='ru';
    const input=(key:keyof Budget,label:string,max:number,min=0)=>
      this.field('budget-'+key,label,run.budget[key],n=>run.budget[key]=n,min,max);
    return '<h4>'+threatLabel(run.attack,ru)+' · '+t('Прогноз','Forecast')+'</h4>'+
      '<div class="sb-flex">'+run.offers.map(role=>this.edit('offer-'+role,economyLabel(role,ru),
        ()=>run.selectOffer(role),role===run.offer.role?'active':'')).join('')+'</div>'+
      '<div class="sb-forecast"></div><p>'+t('Только расчёт. Волны берутся из редактора. Награда за базовый состав',
        'Preview only. Uses edited waves. Base roster reward')+' '+run.offer.min+'–'+run.offer.max+'.</p>'+
      input('reward',t('За зачистку','Clear reward'),10000)+
      input('drop',t('Шанс выпадения $, %','Cash drop chance, %'),100)+
      input('paid',t('Расход от попаданий, %','Paid ammo / hits, %'),sandboxLimits.maxPaidPercent)+
      input('repairs',t('Ремонт за планету','Total repairs'),10000)+
      input('price',t('Цена ящика','Box price'),1000)+input('size',t('Патронов в ящике','Ammo per box'),1000,1)+
      input('stock',t('Запас патронов','Starting ammo'),10000)+
      '<div class="sb-grid">'+this.edit('shipAmmo',t('Из турелей','From turrets'),()=>{
        run.budget.stock=this.c.world.placedTurrets.reduce((n,t)=>n+(t.isDestroyed||t.infiniteAmmo?0:t.ammo),0);
      })+this.edit('resetBudget',t('Сбросить','Reset'),()=>run.resetBudget())+'</div>'+
      '<p>'+t('Попадания рассчитаны для MK 1. В итоге учтена стоимость всех потраченных патронов. Стартовый резерв учитывает запас, закупку целых ящиков до каждой волны и сбор всех денег после неё. Ремонт распределён по волнам. С боссов всегда выпадают деньги.',
        'Hits assume MK 1. Net includes all ammo spent. Reserve uses pooled stock, whole boxes bought before each wave and all drops collected afterwards. Repairs are spread across waves. Bosses always drop cash.')+'</p>';
  }
  private wave(){
    const run=this.c.run, labels=foes();
    const pack=run.selected;
    const ru=languageSettings.language==='ru';
    const preset=scenarios[run.attack.scenario];
    const pattern='patterns' in preset?patternTitle(preset.patterns[run.number-1],ru):attackLabel(run.attack,ru);
    const variants=attacks.map(a=>a.danger===run.attack.danger?
      this.edit('army-'+a.scenario,armyBriefing(a,ru).title,()=>run.select(a.scenario,1),run.attack===a?'active':''):'').join('');
    const skulls=baseAttacks.map(({danger,scenario},i)=>this.edit('rank'+(i+1),danger==='diamond'?'◆':danger+' ☠',
      ()=>run.select(scenario,1),run.attack.danger===danger?'active':'')).join('');
    const groups=run.packs.map((_,i)=>this.edit('pack'+i,String(i+1),()=>run.selectPack(i),
      run.packIndex===i?'active':'')).join('');
    const waves=run.presets.map((_,i)=>this.edit('wave'+i,String(i+1),()=>run.select(run.scenario,i+1),
      (run.number===i+1?'active':'')+(run.hasDraft(i+1)?' modified':''))).join('');
    return '<div class="sb-flex">'+skulls+'</div><div class="sb-flex">'+variants+'</div>'+
      this.row(t('Волна','Wave'),waves)+'<h4>'+pattern+'</h4><p class="sb-times"></p>'+
      '<p class="sb-save"></p><h4 class="sb-total"></h4>'+
      this.row(t('Пачки','Packs'),groups)+
      this.row(t('Порядок','Order'),this.edit('prevPack','←',()=>run.movePack(-1),'',!run.packIndex)+
        this.edit('nextPack','→',()=>run.movePack(1),'',run.packIndex===run.packs.length-1)+
        this.edit('addPack',t('+ Пачка','+ Pack'),()=>run.addPack(),'',run.packs.length>=sandboxLimits.enemies)+
        this.edit('removePack','×',()=>run.removePack(),'danger',run.packs.length===1))+
      '<h4>'+t('Пачка ','Pack ')+(run.packIndex+1)+'</h4>'+
      [...enemyKinds,'bosses' as const].map(k=>this.field(k,labels[k],pack.roster[k],v=>pack.roster[k]=v,0,sandboxLimits.enemies)).join('')+
      this.row(t('Тип босса','Boss type'),this.edit('bossKind',pack.bossKind?labels[pack.bossKind]:t('Любой','Any'),()=>{
        pack.bossKind=enemyKinds[pack.bossKind?enemyKinds.indexOf(pack.bossKind)+1:0];
        run.saveWave();
      }))+

      this.field('interval',t('Интервал, с','Interval, s'),pack.intervalSeconds,v=>pack.intervalSeconds=v,sandboxLimits.minInterval,sandboxLimits.maxInterval,.1)+
      (run.packIndex+1<run.packs.length?this.field('pause',t('Пауза после, с','Pause after, s'),
        pack.pauseAfterSeconds,v=>pack.pauseAfterSeconds=v,0,sandboxLimits.maxDelay,.1):'')+
      '<h4>'+t('Вся волна','Entire wave')+'</h4>'+
      this.field('delay',t('До атаки, с','Countdown, s'),run.delay,v=>run.delay=v,1,sandboxLimits.maxDelay)+
      this.field('seed',t('Порядок · seed','Order · seed'),run.seed,v=>run.seed=v,0,4294967295)+
      '<p>'+t('Один seed повторяет порядок врагов и позиции боссов.','Same seed repeats the landing order and boss slots.')+'</p>'+
      this.edit('resetWave',t('Вернуть базовую волну','Reset this wave'),()=>run.resetWave(),'wide');
  }
  private flags(){
    const flags=this.c.run.flags;
    const labels={free:t('Бесплатные покупки','Free purchases'),ammo:t('Патроны турелей ∞','Unlimited turret ammo'),
      core:t('Бессмертие ядра','Invincible core'),player:t('Бессмертие игрока','Invincible player')};
    return '<h4>'+t('Условия теста','Test settings')+'</h4><div class="sb-grid">'+
      (Object.keys(flags) as (keyof typeof flags)[]).map(k=>this.edit(k,labels[k],()=>{
        flags[k]=!flags[k];this.c.applyFlags();
      },flags[k]?'active':'')).join('')+'</div>';
  }
  private showSector(forceDiamond:boolean){
    const travel=new GalaxyTravel(Math.random,undefined,this.order.length+1,{signal:true,forceDiamond});
    this.preview?.dispose();
    this.preview=new GalaxyMap(travel,()=>{this.preview?.dispose();this.preview=undefined;});
    this.preview.open();
  }
  private ship(){
    const c=this.c, order=this.order;
    const tier=galaxyConfig.difficultyByRooms[order.length];
    const move=(i:number,j:number)=>{[order[i],order[j]]=[order[j],order[i]];};
    return '<h4>'+t('От ядра к шлюзу','Core to airlock')+'</h4>'+
      order.map((k,i)=>this.row((i+1)+' · '+name(k),
        this.edit('up'+i,'↑',()=>move(i,i-1),'',!i)+this.edit('down'+i,'↓',()=>move(i,i+1),'',i===order.length-1)+
        this.edit('remove'+k,'×',()=>order.splice(i,1),'danger'))).join('')+
      '<div class="sb-grid">'+roomKinds.filter(k=>!order.includes(k)).map(k=>
        this.edit('add'+k,'+ '+name(k),()=>order.push(k))).join('')+'</div>'+
      '<h4>'+t('Угрозы на карте','Map threats')+' · '+(order.length+1)+'</h4>'+
      '<p>'+t('Передышка','Rest')+' '+tier.rest.join('–')+' · '+t('Основные','Main')+' '+tier.main.join('–')+
        ' · '+t('Риск','Risk')+' '+tier.risk.join('–')+'</p>'+
      '<div class="sb-grid">'+this.button('previewMap',t('Карта','Map'),()=>this.showSector(false))+
        this.button('previewDiamond',t('С алмазом','With diamond'),()=>this.showSector(true),'',!tier.diamond)+'</div>'+
      '<p>'+t('Пересборка сбросит оборону и имущество стенда. Основной забег сохранён.','Rebuild resets sandbox defenses and inventory. Campaign saves are separate.')+'</p>'+
      this.button('rebuild',t('Пересобрать корабль','Rebuild ship'),()=>c.changeShip(order),'wide')+
      this.flags();
  }
  private defenses(){
    const c=this.c,w=c.world;
    const rooms=['core',...c.run.modules];
    const slots=c.slots.filter(slot=>slot.roomId===this.room);
    return '<div class="sb-grid">'+
      this.edit('fill',t('Занять все слоты','Fill slots'),()=>c.allTurrets('build'))+
      this.edit('removeAll',t('Снять все','Remove all'),()=>c.allTurrets('remove'),'danger')+
      this.edit('upgradeAll',t('Все на ур. 2','Upgrade all'),()=>c.allTurrets('upgrade'))+
      this.edit('reloadAll',t('Пополнить БК','Refill all'),()=>c.allTurrets('refill'))+
      '</div>'+this.edit('heal',t('Восстановить всё','Restore all'),()=>c.repairAll(),'wide')+
      '<h4>'+t('Комната','Room')+'</h4><div class="sb-flex">'+rooms.map(id=>
        this.edit('room'+id,name(id),()=>this.room=id,this.room===id?'active':'')).join('')+'</div>'+
      this.edit('go',t('Переместиться в комнату','Teleport to room'),()=>c.go(this.room),'wide',!!w.rooms.activeControl)+
      slots.map((cell,i)=>{
        const turret=w.defenses.at(cell);
        const act=(a:TurretAction,label:string,cls='')=>this.edit(a+i,label,()=>c.turret(cell,a),cls);
        const head=t('Место ','Slot ')+(i+1);
        if(!turret)return this.row(head,act('build',t('+ Турель','+ Turret')));
        const meter=(id:'hp'|'ammo',label:string,n:number,max:number)=>`<label>${label}
          <input type="range" min="0" max="${max}" value="${n}" data-slot="${i}" data-stat="${id}">
          <b>${n}</b></label>`;
        return '<article>'+this.row(head+' · MK '+turret.level,
          (turret.isDestroyed?act('repair',t('Починить','Repair')):turret.getNextUpgrade()?act('upgrade','↑ MK 2'):'')+
          act('remove','×','danger'))+meter('hp','HP',turret.health,turret.maxHealth)+
          meter('ammo',t('БК','Ammo'),turret.ammo,turret.maxAmmo)+'</article>';
      }).join('')+this.devices()+
      '<h4>'+t('Двери от ядра','Doors from core')+'</h4>'+
      w.placedDoors.map((door,i)=>this.row('#'+(i+1)+(door.isDamaged?' ⚠':''),
        this.edit('door'+i,door.state==='closed'?t('Открыть','Open'):t('Закрыть','Close'),
          ()=>c.door(i,door.state==='closed'?'open':'close'),'',door.isJammed)+
        this.edit('break'+i,t('Сломать','Break'),()=>c.door(i,'break'),'danger')+
        this.edit('fix'+i,t('Чинить','Fix'),()=>c.door(i,'repair'),'',!door.isDamaged))).join('');
  }
  private devices(){
    const c=this.c;
    const machine=this.room==='ammoStorage'?c.storage?.conveyor:this.room==='cryoStorage'?c.cryo?.generator:undefined;
    let html='';
    if(machine)html+='<h4>'+t('Механизм','Machine')+'</h4>'+this.row(
      (this.room==='ammoStorage'?t('Конвейер','Conveyor'):t('Генератор','Generator'))+' · '+machine.health.current+' HP',
      this.edit('machine',machine.isAlive?t('Сломать','Break'):t('Починить','Repair'),()=>{
        c.toggleMachine(this.room);
      },machine.isAlive?'danger':'active'));
    if(this.room==='ammoStorage' && c.storage){
      const bench=c.storage.bench,walls=bench.snapshot().walls;
      html+=this.row(t('Баррикады','Barricades'),this.edit('walls','+ '+t('Все','All'),()=>c.walls(true))+
        this.edit('clearWalls',t('Снять','Clear'),()=>c.walls(false)))+
        '<div class="sb-flex">'+storageConfig.barricadeXZ.map((_,i)=>{
          const on=walls.some(w=>w.slot===i);
          return this.edit('wall'+i,i<2?[t('Лево','Left'),t('Право','Right')][i]:'#'+(i-1),()=>c.wall(i,!on),on?'active':'');
        }).join('')+'</div>';
    }
    if(this.room==='greenhouse'){
      const stages=[t('Сломана','Broken'),t('Росток','Sprout'),t('Растёт','Growing'),t('Спелая','Ripe')];
      html+='<h4>'+t('Грядки','Plants')+'</h4><div class="sb-grid">'+c.plants.map((bed,i)=>{
        const s=['broken','sprout','forming','ripe'].indexOf(bed.stage);
        return this.edit('bed'+i,(i+1)+' · '+stages[s],()=>c.cyclePlant(i),s===3?'active':'');
      }).join('')+'</div>';
    }
    return html;
  }

  private report(){
    const r=this.c.run.report!;
    const prev=this.c.run.previous;
    const title={won:t('Победа','Victory'),lost:t('Поражение','Defeat'),stopped:t('Остановлено','Stopped')};
    const stat=(label:string,value:number|string)=>this.row(label,'<strong>'+value+'</strong>');
    return '<h4>'+title[r.outcome]+' · '+r.seconds.toFixed(1)+' '+t('с с подготовкой','s incl. prep')+'</h4>'+
      stat(t('Уничтожено','Kills'),r.kills+' / '+r.total)+
      stat(t('Потери HP · ядро / игрок','HP lost · core / player'),r.coreLoss+' / '+r.playerLoss)+
      stat(t('Пробито дверей','Doors breached'),r.doors)+
      stat(t('Разбито турелей','Turrets destroyed'),r.turrets)+
      stat(t('Сломано механизмов','Machines lost'),r.machines)+
      stat(t('Баррикады / грядки','Barricades / beds'),r.walls+' / '+r.beds)+
      '<h4>'+t('Урон по врагам','Enemy damage')+'</h4>'+
      stat(t('Игрок','Player'),Math.round(r.damage.player))+
      stat(t('Турели','Turrets'),Math.round(r.damage.turrets))+
      stat(t('Тыквы','Pumpkins'),Math.round(r.damage.pumpkins))+
      stat(t('Выстрелы турелей / расход БК','Turret shots / ammo used'),r.shots+' / '+r.ammo)+
      stat(t('Прогноз БК на волну','Predicted ammo for wave'),r.predictedAmmo)+
      (r.outcome==='won'?stat(t('Расход от попаданий MK 1','Ammo / MK 1 hits'),Math.round(100*r.ammo/r.hits)+'%'):'')+
      stat(t('Выпало денег','Cash drops'),r.dropped)+
      stat(t('Изменение баланса','Balance change'),r.coins)+
      stat(t('Запасные ящики и ремонт*','Ammo and repairs*'),r.costs)+
      '<p>'+t('* Оценка в долларах за патроны, баррикады, грядки, генератор и конвейер.','* Estimated cost in dollars for ammo, barricades, beds, generator and conveyor.')+'</p>'+
      (prev?'<h4>'+t('Прошлый тест','Previous test')+' · '+title[prev.outcome]+'</h4>'+
        stat(t('Уничтожено','Kills'),prev.kills+' / '+prev.total)+
        stat(t('Потери ядра / расход БК','Core loss / ammo used'),prev.coreLoss+' / '+prev.ammo)+
        stat(t('Время, с','Time, s'),prev.seconds.toFixed(1)):'');
  }
  private render(preserve=false){
    this.actions.clear();
    const c=this.c,report=c.run.report;
    const scroll=preserve?this.root.querySelector('.sb-scroll')?.scrollTop??0:0;
    if(!this.isOpen){
      this.root.innerHTML=this.button('open','DEV · Tab',()=>this.open());
      return;
    }
    const resume=()=>void this.close();
    const title=c.canEdit?t('Дев-стенд','Sandbox'):report?t('Итоги волны','Results'):t('Пауза','Paused');
    let head='<header><strong>'+title+'</strong>'+this.button('menu',t('Меню','Menu'),this.menu)+
      (report?'':this.button('close','×',resume))+'</header>';
    let body,footer;
    if(c.canEdit){
      const tabs={wave:t('Волна','Wave'),defense:t('Оборона','Defense'),ship:t('Корабль','Ship'),economy:t('Экономика','Economy')};
      head+='<nav>'+Object.entries(tabs).map(([k,label])=>this.button(k,label,()=>{
        this.tab=k;this.render();
      },this.tab===k?'active':'')).join('')+'</nav>';
      body=this.tab==='wave'?this.wave():this.tab==='ship'?this.ship():this.tab==='economy'?this.economy():this.defenses();
      footer=this.button('resume',t('Осмотр · Tab','Explore · Tab'),resume)+
        this.button('start',t('Запустить','Start'),()=>{c.start();resume();},'primary',!c.canStart);
    }else{
      body=report?this.report():this.row(t('Врагов осталось','Enemies left'),String(c.world.waves.enemiesRemaining))+
        this.edit('stop',t('Остановить и показать итоги','Stop and show results'),()=>c.finish('stopped'),'danger wide');
      if(report?.outcome==='won')body+=this.button('keep',t('Продолжить с потерями','Keep damage'),()=>c.reset('keep'),'wide');
      footer=(report?this.button('edit',t('До боя','Restore setup'),()=>c.reset('edit')):
        this.button('resume',t('Продолжить','Resume'),resume))+
        this.button('replay',t('Повторить','Replay'),()=>c.reset('replay'),'primary');
    }
    this.root.innerHTML=head+'<div class="sb-scroll">'+body+'</div><footer>'+footer+'</footer>';
    this.root.querySelector('.sb-scroll')!.scrollTop=scroll;
    this.validation();
  }
}
