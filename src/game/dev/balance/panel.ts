import type { Attempt } from './journal';
import { tempo, type Tempo } from './preset';
import type { Feedback } from './summary';
import './stand.css';

export function download(name:string,data:unknown){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download=name+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}

export function row(attempt:Attempt){
  const {meta,waves:[w],result:r,feedback:f}=attempt;
  return {
    attemptId:meta.attemptId,presetId:meta.presetId,source:meta.source,scenario:meta.scenario,
    outcome:r.outcome,comparable:r.comparable,incomplete:r.incomplete,truncated:r.truncated,
    spanMs:w.spawnSpanMs,fullSpan:w.spawnSpanComplete,spawned:w.spawned,peak:w.peakAlive,
    peakAtMs:w.peakAliveAtMs,doorWaitMs:w.blockedMs.closedDoor,
    emptyMs:w.firstEmptyTurretMs,firstRefillMs:w.firstManualRefillMs,playerDamage:w.playerDamage,
    coreDamage:w.coreDamage,spent:w.spent,rounds:w.roundsSpent,refills:w.refills,
    fun:f?.fun??null,tension:f?.tension??null,hardest:f?.hardest??null,crateWindow:f?.crateWindow??null,
    mismatches:r.mismatches
  };
}
const sec=(ms:number|null)=>ms===null?'—':(ms/1000).toFixed(1);

export class Panel {
  private root=document.createElement('section');
  constructor(){
    this.root.className='balance-a1';
    document.body.append(this.root);
  }
  hide(){this.root.hidden=true;}
  dispose(){this.root.remove();}
  message(text:string){this.root.hidden=false;this.root.textContent=text;}
  menu(records:Attempt[],start:(s:Tempo,preset:string)=>void,recording:boolean,preset:string){
    this.root.hidden=false;
    this.root.innerHTML=`<div><small>DEV &nbsp; / &nbsp; A1 · Темп · ${recording?'Локальная запись':'Без записи'}</small>
      <h1>Защита реакторной</h1>
      <p>Одна турель · 50 патронов · 10 монет · 15 секунд на подготовку</p>
      <label>Серия <select><option value="base">Базовая</option><option value="reinforced">Усиленная подготовка</option></select></label>
      <p>Повторяйте покупки и расстановку внутри серии. Усиление покупаете сами.</p>
      <nav></nav><p>Порядок ABC → BCA → CAB. F7 завершает попытку досрочно. Данные хранятся в этой вкладке.</p>
      <article></article></div>`;
    const series=this.root.querySelector('select')!;
    series.value=preset;
    const button=(root:HTMLElement,title:string,action:()=>void)=>{
      const b=document.createElement('button');b.textContent=title;b.onclick=action;root.append(b);
    };
    const nav=this.root.querySelector('nav')!;
    tempo.forEach((s,i)=>button(nav,'Бой '+'ABC'[i],()=>start(s,series.value)));
    if(!records.length)return;
    const box=this.root.querySelector('article')!;
    const last=records.at(-1)!;
    button(nav,'Повторить',()=>start(last.meta.scenario,last.meta.presetId));
    button(nav,'Сводка JSON',()=>download('A1-summary',records.map(row)));
    box.innerHTML=`<p>Время в секундах от старта подготовки. * Неполная высадка. × Исключено из сравнения.
      Урон указан до лечения. Хранятся последние 12 боёв.</p><table><thead><tr>
      <th>Серия</th><th>Бой</th><th>Исход</th><th>Высадка</th><th>Пик / сек</th><th>У двери</th>
      <th>Пусто</th><th>Урон<br>игрок / ядро</th><th>Патроны /<br>золото</th><th>Пополн.</th>
      <th>Весело /<br>напряжённо</th><th>Самое трудное</th><th>JSON</th><th>Примечания</th></tr></thead><tbody></tbody></table>`;
    const body=box.querySelector('tbody')!;
    records.forEach(record=>{
      const r=row(record);
      const tr=body.insertRow();
      const cells=[r.presetId+' · '+r.source,r.scenario,r.outcome+(r.comparable?'':' ×'),
        sec(r.spanMs)+(r.fullSpan?'':'*'),r.peak+' / '+sec(r.peakAtMs),sec(r.doorWaitMs),sec(r.emptyMs),
        r.playerDamage+' / '+r.coreDamage,r.rounds+' / '+r.spent,r.refills,
        (r.fun??'—')+' / '+(r.tension??'—'),r.hardest??'—'];
      for(const value of cells)tr.insertCell().textContent=String(value);
      button(tr.insertCell(),'Экспорт',()=>download('A1-'+r.attemptId,record));
      tr.insertCell().textContent=[record.result.reason,r.truncated?'Журнал усечён':'',...r.mismatches,r.crateWindow].filter(Boolean).join(' · ');
    });
  }
  ask(done:(feedback:Feedback|null)=>void){
    this.root.hidden=false;
    const scale='<option value="">Пропустить</option>'+[1,2,3,4,5].map(x=>'<option>'+x+'</option>').join('');
    this.root.innerHTML=`<form><small>DEV / A1 · Запись завершена</small><h1>Как прошёл бой?</h1>
      <label>Насколько было весело? <select name="fun">${scale}</select></label>
      <label>Насколько было напряжённо? <select name="tension">${scale}</select></label>
      <label>Когда было тяжелее всего? <select name="hardest"><option value="">Пропустить</option>
      <option>Начало</option><option>Середина</option><option>Конец</option><option>Равномерно</option><option>Нигде</option></select></label>
      <label>Когда удалось отойти за ящиком? <input name="crateWindow" maxlength="400"></label>
      <nav><button>К результатам</button><button type="button">Пропустить</button></nav></form>`;
    const form=this.root.querySelector('form')!;
    form.querySelector<HTMLButtonElement>('[type=button]')!.onclick=()=>done(null);
    form.onsubmit=e=>{
      e.preventDefault();
      const d=new FormData(form);
      const feedback={fun:Number(d.get('fun'))||null,tension:Number(d.get('tension'))||null,
        hardest:String(d.get('hardest'))||null,crateWindow:String(d.get('crateWindow')).trim()||null};
      done(Object.values(feedback).some(Boolean)?feedback:null);
    };
  }
}
