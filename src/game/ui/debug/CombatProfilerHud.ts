import type { FrameSample } from '../../systems/diagnostics/FrameMetrics';
import './combatProfiler.css';

type Metric = readonly [string,(frame:FrameSample)=>number|undefined];

const overview:Metric[]=[
  ['Кадр',f=>f.delta],
  ['CPU игры',f=>f.cpu],
  ['Рендер CPU',f=>Math.max(0,f.parts.render-f.physics)],
  ['GPU',f=>f.gpu],
  ['Физика',f=>f.physics],
  ['Враги',f=>f.parts.zombieLogic+f.parts.zombieVisual],
  ['Турели',f=>f.parts.turretLogic+f.parts.turretVisual],
  ['Снаряды',f=>f.parts.projectiles],
  ['Урон врагам',f=>f.zombieParts.damage]
];
const destruction:Metric[]=[
  ['Попадания',f=>f.zombieParts.damage],
  ['  Поза',f=>f.impact.pose],
  ['  Поиск',f=>f.impact.search],
  ['  Отрыв',f=>f.impact.apply],
  ['  Оболочка',f=>f.impact.shell],
  ['Смерть',f=>f.zombieParts.death],
  ['Мусор',f=>f.vacuumParts.debrisUpdate]
];
const simulation:Metric[]=[
  ['Логика врагов',f=>f.parts.zombieLogic],
  ['  Путь',f=>f.zombieParts.pathBuild],
  ['Анимации',f=>f.parts.zombieVisual],
  ['Спавн',f=>f.zombieParts.prepare+f.zombieParts.spawn],
  ['Игрок',f=>f.parts.player],
  ['Предмет',f=>f.parts.heldItem],
  ['Мир',f=>f.parts.world],
  ['Интерфейс',f=>f.parts.ui]
];

const pages=[overview,destruction,simulation];
const format=(ms:number)=>(ms>=100?Math.round(ms).toString():ms.toFixed(1)).padStart(6);

// Only the FPS button consumes touches. A swipe across the panel still controls the camera.
export class CombatProfilerHud {
  private readonly panel=document.createElement('pre');
  private page=0;
  private active=false;
  constructor(private readonly root:HTMLElement,private readonly button:HTMLButtonElement,
    private readonly onChange:(visible:boolean)=>void){
    this.panel.className='combat-profiler';
    root.append(this.panel);
    this.button.onclick=()=>{
      this.page=(this.page+1)%(pages.length+1);
      this.sync();
    };
    this.setEnabled(false);
  }

  get visible(){return this.active && this.page<pages.length;}
  setEnabled(enabled:boolean){
    this.active=enabled;
    this.button.disabled=!enabled;
    this.sync();
  }
  private sync(){
    this.root.classList.toggle('show-combat-profiler',this.visible);
    this.panel.hidden=!this.visible;
    this.button.title=this.active?'Кадр → Разрушение → Сцена → Турели':'';
    if(this.visible)this.panel.textContent='Замер…';
    this.onChange(this.visible);
  }
  update(frames:readonly FrameSample[]){
    if(!this.visible || !frames.length)return;
    const last=frames[frames.length-1];
    const lines=[(['КАДР','УРОН','СЦЕНА'][this.page]+' 5с · мс').padEnd(13)+'  сред   пик'];
    for(const [label,get] of pages[this.page]){
      let sum=0,peak=0,count=0;
      for(const f of frames){
        const ms=get(f);
        if(ms===undefined)continue;
        count++;
        sum+=ms;
        peak=Math.max(peak,ms);
      }
      lines.push(label.padEnd(13)+(count ? format(sum/count)+format(peak) : '     —     —'));
    }
    if(this.page===0)lines.push(`Враги ${last.enemies}  Draw ${last.draws}`);
    else if(this.page===1){
      let hits=0,removed=0;
      for(const f of frames){hits+=f.hits;removed+=f.removed;}
      lines.push(`Удары ${hits}  Воксели ${removed}`,`Мусор ${last.debris}  Физ. ${last.physical}`);
    }else lines.push(`Позы ${last.zombieAnimated}/${last.zombieUpdated}`,`Обломки ${last.debris}`);
    this.panel.textContent=lines.join('\n');
  }
  dispose(){
    this.button.onclick=null;
    this.panel.remove();
    this.root.classList.remove('show-combat-profiler');
  }
}
