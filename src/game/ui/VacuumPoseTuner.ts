import type {
  VacuumPoseAngles, VacuumPosePosition, VacuumView
} from '../entities/weapons/variants/vacuum/view/VacuumView';

type Axis='x'|'y'|'z';
type Kind='rotation'|'position';
type Values={x:number;y:number;z:number};
const axes:readonly Axis[]=['z','y','x'];
const storageKey='kubotseh-vacuum-pose-v1';

export class VacuumPoseTuner {
  private readonly opener=document.createElement('button');
  private readonly root=document.createElement('section');
  private readonly status=document.createElement('small');
  private readonly controls=new Map<string,{range:HTMLInputElement;number:HTMLInputElement}>();
  private readonly defaults:{rotation:VacuumPoseAngles;position:VacuumPosePosition};
  private values:{rotation:Values;position:Values};

  constructor(private readonly view:VacuumView,onOpen:()=>void,onClose:()=>void) {
    this.defaults={rotation:view.poseAnglesDegrees,position:view.posePositionMeters};
    this.values={rotation:{...this.defaults.rotation},position:{...this.defaults.position}};
    this.restore();

    this.opener.type='button';
    this.opener.className='vacuum-pose-opener';
    this.opener.textContent='Пылесос · F7';
    this.opener.addEventListener('click',onOpen);

    this.root.className='vacuum-pose-tuner';
    this.root.hidden=true;
    const title=document.createElement('strong');
    title.textContent='Положение пылесоса';
    this.root.append(title);
    this.addHeading('Поворот относительно камеры · градусы');
    for(const axis of axes)this.addAxis('rotation',axis);
    this.addHeading('Положение относительно камеры · метры');
    for(const axis of axes)this.addAxis('position',axis);

    const actions=document.createElement('div');
    actions.className='vacuum-pose-tuner__actions';
    actions.append(
      this.button('Сбросить',()=>this.reset()),
      this.button('Копировать',()=>{void this.copyValues();}),
      this.button('Вернуться в игру',onClose)
    );
    this.root.append(actions,this.status);
    document.querySelector('#workshop')!.append(this.opener,this.root);
    this.syncControls();
  }

  get isOpen():boolean { return !this.root.hidden; }

  show():void {
    this.root.hidden=false;
    this.opener.hidden=true;
    this.controls.get('rotation-z')?.range.focus();
  }

  hide():void {
    this.root.hidden=true;
    this.opener.hidden=false;
  }

  dispose():void { this.root.remove(); this.opener.remove(); }

  private addHeading(label:string):void {
    const heading=document.createElement('small');
    heading.className='vacuum-pose-tuner__heading';
    heading.textContent=label;
    this.root.append(heading);
  }

  private addAxis(kind:Kind,axis:Axis):void {
    const row=document.createElement('label');
    row.className='vacuum-pose-tuner__axis';
    const name=document.createElement('span');
    name.textContent=axis.toUpperCase();
    const range=document.createElement('input');
    const number=document.createElement('input');
    range.type='range';
    number.type='number';
    const min=kind==='rotation' ? -180 : axis==='z' ? 0.1 : -2;
    const max=kind==='rotation' ? 180 : axis==='z' ? 4 : 2;
    const step=kind==='rotation' ? 0.5 : 0.01;
    for(const input of [range,number]) {
      input.min=String(min); input.max=String(max); input.step=String(step);
      input.setAttribute('aria-label',`${kind==='rotation'?'Поворот':'Положение'} ${axis.toUpperCase()}`);
    }
    range.addEventListener('input',()=>this.setAxis(kind,axis,Number(range.value)));
    number.addEventListener('input',()=>{
      if(number.value!=='')this.setAxis(kind,axis,Number(number.value));
    });
    number.addEventListener('change',()=>{
      number.value=this.format(this.values[kind][axis],kind);
    });
    row.append(name,range,number);
    this.controls.set(`${kind}-${axis}`,{range,number});
    this.root.append(row);
  }

  private setAxis(kind:Kind,axis:Axis,value:number):void {
    if(!Number.isFinite(value))return;
    const min=kind==='rotation' ? -180 : axis==='z' ? 0.1 : -2;
    const max=kind==='rotation' ? 180 : axis==='z' ? 4 : 2;
    this.values[kind][axis]=Math.max(min,Math.min(max,value));
    if(kind==='rotation')this.view.setPoseAnglesDegrees(this.values.rotation);
    else this.view.setPosePositionMeters(this.values.position);
    this.syncControls();
    this.persist();
  }

  private syncControls():void {
    for(const kind of ['rotation','position'] as const)for(const axis of axes) {
      const control=this.controls.get(`${kind}-${axis}`);
      if(!control)continue;
      const value=this.format(this.values[kind][axis],kind);
      control.range.value=value;
      if(document.activeElement!==control.number)control.number.value=value;
    }
    const r=this.values.rotation,p=this.values.position;
    this.status.textContent=`Углы X ${this.format(r.x,'rotation')}° · Y ${this.format(r.y,'rotation')}° · Z ${this.format(r.z,'rotation')}°\n`+
      `Позиция X ${this.format(p.x,'position')} · Y ${this.format(p.y,'position')} · Z ${this.format(p.z,'position')}`;
  }

  private reset():void {
    this.values={rotation:{...this.defaults.rotation},position:{...this.defaults.position}};
    this.view.setPoseAnglesDegrees(this.values.rotation);
    this.view.resetPosePosition();
    this.syncControls();
    try { localStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
  }

  private async copyValues():Promise<void> {
    const r=this.values.rotation,p=this.values.position;
    const text=`Пылесос — углы: X ${this.format(r.x,'rotation')}°, Y ${this.format(r.y,'rotation')}°, Z ${this.format(r.z,'rotation')}°; `+
      `положение: X ${this.format(p.x,'position')}, Y ${this.format(p.y,'position')}, Z ${this.format(p.z,'position')}`;
    try {
      await navigator.clipboard.writeText(text);
      this.status.textContent='Углы и положение скопированы';
    } catch {
      this.status.textContent=text;
    }
  }

  private restore():void {
    try {
      const saved=JSON.parse(localStorage.getItem(storageKey) ?? 'null') as
        {rotation?:Partial<Values>;position?:Partial<Values>}&Partial<Values>|null;
      if(!saved)return;
      // Earlier versions stored only the three rotation values at the top level.
      const rotation=saved.rotation ?? saved;
      if(axes.every(axis=>Number.isFinite(rotation[axis]))) {
        for(const axis of axes)this.values.rotation[axis]=Math.max(-180,Math.min(180,rotation[axis]!));
        this.view.setPoseAnglesDegrees(this.values.rotation);
      }
      if(saved.position && axes.every(axis=>Number.isFinite(saved.position?.[axis]))) {
        for(const axis of axes) {
          const min=axis==='z' ? 0.1 : -2;
          const max=axis==='z' ? 4 : 2;
          this.values.position[axis]=Math.max(min,Math.min(max,saved.position[axis]!));
        }
        this.view.setPosePositionMeters(this.values.position);
      }
    } catch { /* Storage is optional. */ }
  }

  private persist():void {
    try { localStorage.setItem(storageKey,JSON.stringify(this.values)); }
    catch { /* Storage is optional. */ }
  }

  private format(value:number,kind:Kind):string {
    return value.toFixed(kind==='rotation' ? 1 : 2);
  }

  private button(label:string,onClick:()=>void):HTMLButtonElement {
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.addEventListener('click',onClick);
    return button;
  }
}
