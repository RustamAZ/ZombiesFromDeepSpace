import type { Engine, Scene } from '@babylonjs/core';
import type { SceneStatistics } from '../../systems/diagnostics/SceneStatistics';
import type { FrameMetrics, FrameSample, FramePart, ImpactPart, VacuumPart, ZombiePart } from '../../systems/diagnostics/FrameMetrics';
import { CombatProfilerHud } from './CombatProfilerHud';


const zombieParts:readonly ZombiePart[]=[
  'visibility','target','controller','pathBuild','sight','crowd','combat',
  'limbPose','bodyPose','death','damage','prepare','spawn'
];
const zombieLabels:Record<ZombiePart,string>={
  visibility:'Видимость / отсечение',target:'Выбор цели',
  controller:'ИИ: движение и проверки',pathBuild:'Построение маршрута',
  sight:'Проверка линии зрения',
  crowd:'Обновление толпы',combat:'Атака и поворот головы',
  limbPose:'Анимация конечностей',bodyPose:'Поза тела и головы',
  death:'Падение и распад',damage:'Попадания / разрушение',
  prepare:'Подготовка моделей',spawn:'Появление зомби'
};
const vacuumParts:readonly VacuumPart[]=['search','raycast','conversion','retarget','debrisUpdate'];
const vacuumLabels:Record<VacuumPart,string>={
  search:'Поиск и сортировка мусора',raycast:'Лучи до фрагментов',
  conversion:'Снятие физики / батч',retarget:'Перенаправление тяги',
  debrisUpdate:'Обновление всего мусора'
};
const parts:readonly FramePart[]=[
  'player','heldItem','projectiles','zombieLogic','zombieVisual',
  'turretLogic','turretVisual','world','ui','render'
];
type BrowserHeap={usedJSHeapSize:number;totalJSHeapSize:number};

export class FrameProfiler implements FrameMetrics {
  private readonly root=document.createElement('section');
  private readonly body=document.createElement('pre');
  private readonly frames:FrameSample[]=[];
  private readonly heapSamples:{at:number;used:number}[]=[];
  private readonly current=Object.fromEntries(parts.map(part=>[part,0])) as Record<FramePart,number>;
  private readonly currentZombie=Object.fromEntries(zombieParts.map(part=>[part,0])) as Record<ZombiePart,number>;
  private readonly currentVacuum=Object.fromEntries(vacuumParts.map(part=>[part,0])) as Record<VacuumPart,number>;
  private zombieUpdated=0;
  private zombieAnimated=0;
  private frameStart=0;
  private lastDisplay=0;
  private statistics?:SceneStatistics;
  private compact?:CombatProfilerHud;
  private gpuSamples=0;
  private captureGpu=false;
  private detachPhysics?:()=>void;
  private physics=0;
  private hits=0;
  private removed=0;
  private readonly impact={pose:0,search:0,apply:0,shell:0};

  constructor(private readonly engine:Engine, visible:boolean) {
    this.root.className='frame-profiler';
    this.root.hidden=!visible;
    const heading=document.createElement('button');
    heading.type='button';
    heading.textContent='ПРОФИЛЬ ЗОМБИ И УБОРКИ · 5 СЕК';
    heading.addEventListener('click',()=>this.root.classList.toggle('frame-profiler--collapsed'));
    this.root.append(heading,this.body);
    document.querySelector('#workshop')!.append(this.root);
  }

  attach(statistics: SceneStatistics,scene:Scene,root:HTMLElement,button:HTMLButtonElement): void {
    this.statistics=statistics;
    this.compact=new CombatProfilerHud(root,button,visible=>{
      this.setGpuCapture(visible);
      if(visible)this.compact?.update(this.frames);
      else if(this.root.hidden)this.frames.length=0;
    });
    let start=0;
    const before=scene.onBeforePhysicsObservable.add(()=>{start=this.stamp();});
    const after=scene.onAfterPhysicsObservable.add(()=>{this.physics+=this.stamp()-start;});
    this.detachPhysics=()=>{before.remove();after.remove();};
  }
  setTouchMode(touch:boolean){
    const mode=new URLSearchParams(location.search).get('perf');
    this.compact?.setEnabled(mode==='compact' || (touch && !mode));
  }
  beginFrame():void {
    this.physics=this.hits=this.removed=0;
    this.impact.pose=this.impact.search=this.impact.apply=this.impact.shell=0;
    if(this.compact?.visible)this.engine._drawCalls.fetchNewFrame();
    for(const part of parts)this.current[part]=0;
    for(const part of zombieParts)this.currentZombie[part]=0;
    for(const part of vacuumParts)this.currentVacuum[part]=0;
    this.zombieUpdated=0;
    this.zombieAnimated=0;
    this.frameStart=performance.now();
  }
  stamp():number { return performance.now(); }
  add(part:FramePart,milliseconds:number):void {
    this.current[part]+=Math.max(0,milliseconds);
  }
  value(part:FramePart):number { return this.current[part]; }
  addZombie(part:ZombiePart,milliseconds:number):void {
    this.currentZombie[part]+=Math.max(0,milliseconds);
  }
  zombieValue(part:ZombiePart):number { return this.currentZombie[part]; }
  addImpact(part:ImpactPart,ms:number){this.impact[part]+=ms;}
  noteHit(removedCells:number){this.hits++;this.removed+=removedCells;}
  addVacuum(part:VacuumPart,milliseconds:number):void {
    this.currentVacuum[part]+=Math.max(0,milliseconds);
  }
  vacuumValue(part:VacuumPart):number { return this.currentVacuum[part]; }
  noteZombieUpdate(animated:boolean):void {
    this.zombieUpdated++;
    if(animated)this.zombieAnimated++;
  }
  get worldTrackedMs():number {
    return this.current.zombieLogic+this.current.zombieVisual+
      this.current.turretLogic+this.current.turretVisual;
  }
  endFrame():void {
    if(this.root.hidden && !this.compact?.visible)return;
    const at=performance.now();
    const sample:FrameSample={
      at,delta:this.engine.getDeltaTime(),cpu:at-this.frameStart,parts:{...this.current},
      zombieParts:{...this.currentZombie},vacuumParts:{...this.currentVacuum},
      zombieUpdated:this.zombieUpdated,
      zombieAnimated:this.zombieAnimated,
      impact:{...this.impact},physics:this.physics,hits:this.hits,removed:this.removed,
      draws:this.engine._drawCalls.current,gpu:this.gpuTimeMs(),
      debris:this.statistics?.debrisCount ?? 0,physical:this.statistics?.physicalDebrisCount ?? 0,
      enemies:this.statistics?.livingEnemyCount ?? 0
    };
    this.frames.push(sample);
    while(this.frames.length>1 && this.frames[0].at<at-5000)this.frames.shift();
    if(at-this.lastDisplay>=500) {
      this.lastDisplay=at;
      if(!this.root.hidden)this.show();
      this.compact?.update(this.frames);
    }
  }
  private setGpuCapture(enabled:boolean){
    if(!this.engine.getCaps().timerQuery || this.captureGpu===enabled)return;
    this.captureGpu=enabled;
    this.engine.captureGPUFrameTime(enabled);
    this.gpuSamples=this.engine.getGPUFrameTimeCounter().count;
  }
  private gpuTimeMs():number|undefined {
    if(!this.captureGpu)return;
    // GPU queries resolve asynchronously. Count each result only once.
    const timer=this.engine.getGPUFrameTimeCounter();
    if(timer.count===this.gpuSamples)return;
    this.gpuSamples=timer.count;
    return timer.current/1e6;
  }
  dispose():void {
    this.setGpuCapture(false);
    this.detachPhysics?.();
    this.compact?.dispose();
    this.root.remove();
  }

  private show():void {
    const frames=this.frames,n=frames.length;
    if(!n)return;
    const last=frames[n-1];
    const recent=frames.filter(frame=>frame.at>=last.at-1000);
    const recentAverage=(get:(frame:FrameSample)=>number)=>
      recent.reduce((sum,frame)=>sum+get(frame),0)/recent.length;
    const heap=(performance as Performance & {memory?:BrowserHeap}).memory;
    if(heap) {
      this.heapSamples.push({at:last.at,used:heap.usedJSHeapSize});
      while(this.heapSamples.length>1 && this.heapSamples[0].at<last.at-30000)this.heapSamples.shift();
    }
    const mb=(bytes:number)=>(bytes/1048576).toFixed(1);
    const heapText=heap
      ? `JS heap: ${mb(heap.usedJSHeapSize)} МБ занято / ${mb(heap.totalJSHeapSize)} МБ выделено`+
        `  |  30 с мин./макс. ${mb(Math.min(...this.heapSamples.map(sample=>sample.used)))}`+
        ` / ${mb(Math.max(...this.heapSamples.map(sample=>sample.used)))} МБ`
      : 'JS heap: браузер не предоставляет performance.memory';
    const counts=this.statistics?.getDebugEntityCounts();
    const average=(get:(frame:FrameSample)=>number)=>frames.reduce((sum,frame)=>sum+get(frame),0)/n;
    const zombieTime=(frame:FrameSample)=>zombieParts.reduce((sum,part)=>
      sum+frame.zombieParts[part],0);
    const vacuumTime=(frame:FrameSample)=>vacuumParts.reduce((sum,part)=>
      sum+frame.vacuumParts[part],0);
    const worst=frames.reduce((a,b)=>zombieTime(a)>zombieTime(b)?a:b);
    const worstVacuum=frames.reduce((a,b)=>vacuumTime(a)>vacuumTime(b)?a:b);
    const worstDelta=frames.reduce((max,frame)=>Math.max(max,frame.delta),0);
    const sumDelta=frames.reduce((sum,frame)=>sum+frame.delta,0);
    const fps=sumDelta>0?n*1000/sumDelta:0;
    const ranked=zombieParts.map(part=>({part,avg:average(frame=>frame.zombieParts[part])}))
      .sort((a,b)=>b.avg-a.avg);
    const avgLogic=average(frame=>frame.parts.zombieLogic);
    const avgVisual=average(frame=>frame.parts.zombieVisual);
    const avgDamage=average(frame=>frame.zombieParts.damage);
    const avgSpawn=average(frame=>frame.zombieParts.spawn);
    const avgPrepare=average(frame=>frame.zombieParts.prepare);
    const avgTracked=average(zombieTime);
    const worstLogic=worst.parts.zombieLogic,worstVisual=worst.parts.zombieVisual;
    const unclassified=Math.max(0,avgLogic+avgVisual+avgDamage+avgSpawn+avgPrepare-avgTracked);
    const worstUnclassified=Math.max(0,worstLogic+worstVisual+
      worst.zombieParts.damage+worst.zombieParts.spawn+worst.zombieParts.prepare-zombieTime(worst));
    this.body.textContent=[
      `FPS ${fps.toFixed(0)}  |  кадр сред./макс. ${average(frame=>frame.delta).toFixed(1)} / ${worstDelta.toFixed(1)} мс`,
      `CPU всей игры: среднее ${average(frame=>frame.cpu).toFixed(2)} / пик ${Math.max(...frames.map(frame=>frame.cpu)).toFixed(2)} мс`,
      `Последний кадр: ${last.delta.toFixed(1)} мс / CPU ${last.cpu.toFixed(2)} мс`+
        `  |  за 1 с: кадр ${recentAverage(frame=>frame.delta).toFixed(1)}`+
        ` / CPU ${recentAverage(frame=>frame.cpu).toFixed(2)} мс`,
      `Последний кадр: зомби ${(last.parts.zombieLogic+last.parts.zombieVisual).toFixed(2)}`+
        ` / render ${last.parts.render.toFixed(2)} мс`,
      heapText,
      counts ? `Враги: живых ${counts.alive}, умирают ${counts.dying}, удерживаются после смерти ${counts.retainedDead}` : '',
      counts?.physicsBodies !== undefined ? `Физические тела Havok в сцене: ${counts.physicsBodies}` : '',
      counts ? `Обломки: всего ${counts.debris.total}, физика ${counts.debris.physical},`+
        ` батч ${counts.debris.batched}, отдельные ${counts.debris.standalone},`+
        ` видимые ${counts.debris.visible}, летят в пылесос ${counts.debris.pulling}` : '',
      `Уборка JS: среднее ${average(vacuumTime).toFixed(2)} / пик ${vacuumTime(worstVacuum).toFixed(2)} мс`+
        `  |  CPU этого кадра ${worstVacuum.cpu.toFixed(2)} мс`,
      'Этапы уборки: среднее / кадр с пиком уборки, мс',
      ...vacuumParts.map(part=>`${vacuumLabels[part].padEnd(27)} `+
        `${average(frame=>frame.vacuumParts[part]).toFixed(2).padStart(6)} / `+
        `${worstVacuum.vacuumParts[part].toFixed(2)}`),
      `Текущий кадр: в волне ${frames[n-1].enemies}  |  обработано с манекенами ${frames[n-1].zombieUpdated}  |  поза включена ${frames[n-1].zombieAnimated}`,
      `Зомби JS: среднее ${avgTracked.toFixed(2)} / пик ${zombieTime(worst).toFixed(2)} мс`,
      `  логика ${avgLogic.toFixed(2)} / ${worstLogic.toFixed(2)}  |  поза ${avgVisual.toFixed(2)} / ${worstVisual.toFixed(2)} мс`,
      `  попадания ${avgDamage.toFixed(2)} / ${worst.zombieParts.damage.toFixed(2)}  |  создание ${avgSpawn.toFixed(2)} / ${worst.zombieParts.spawn.toFixed(2)} мс`,
      'Этапы зомби: среднее / кадр с пиком зомби, мс',
      ...ranked.map(({part,avg})=>`${zombieLabels[part].padEnd(27)} ${avg.toFixed(2).padStart(6)} / ${worst.zombieParts[part].toFixed(2)}`),
      `Прочее в обработке зомби   ${unclassified.toFixed(2).padStart(6)} / ${worstUnclassified.toFixed(2)}`,
      `Babylon render всей сцены: ${average(frame=>frame.parts.render).toFixed(2)} / ${worst.parts.render.toFixed(2)} мс`,
      'Рендер включает все объекты сцены; отдельного GPU-времени зомби здесь нет.'
    ].join('\n');
  }
}
