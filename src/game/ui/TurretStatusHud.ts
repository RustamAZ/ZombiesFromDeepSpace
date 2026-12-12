import type { Turret } from '../entities/turrets/Turret';

type Indicator={root:HTMLDivElement;signature:string};

export class TurretStatusHud {
  private readonly root=document.createElement('div');
  private readonly indicators:Indicator[]=[];

  constructor(private readonly turrets: readonly Turret[]) {
    this.root.className='turret-status-hud';
    this.root.setAttribute('aria-label','Состояние турелей');
    document.querySelector('#workshop')!.append(this.root);
  }

  update(visible=true):void {
    this.root.hidden=!visible;
    if(!visible) return;
    const turrets=this.turrets;
    while(this.indicators.length<turrets.length) this.addIndicator();
    this.indicators.forEach((indicator,index)=>{
      const turret=turrets[index];
      indicator.root.hidden=!turret;
      if(turret) this.updateIndicator(indicator,turret,index);
    });
  }

  dispose():void { this.root.remove(); }

  private addIndicator():void {
    const root=document.createElement('div');
    root.className='turret-status';
    const center=document.createElement('span');
    center.className='turret-status__center';
    root.append(center);
    this.root.append(root);
    this.indicators.push({root,signature:''});
  }

  private updateIndicator(indicator:Indicator,turret:Turret,index:number):void {
    const ratio=turret.infiniteAmmo ? 1 : turret.maxAmmo>0 ? Math.max(0,Math.min(1,turret.ammo/turret.maxAmmo)) : 0;
    const state=turret.isDestroyed ? 'destroyed' : ratio<=0 ? 'empty' :
      ratio<=0.2 ? 'low' : ratio<=0.5 ? 'medium' : 'ready';
    const signature=`${state}:${turret.infiniteAmmo}:${turret.ammo}:${turret.maxAmmo}`;
    if(signature===indicator.signature) return;
    indicator.signature=signature;
    indicator.root.className=`turret-status turret-status--${state}`;
    indicator.root.style.setProperty('--turret-progress',`${ratio}turn`);
    indicator.root.setAttribute('aria-label',turret.isDestroyed
      ? `Турель ${index+1}: уничтожена`
      : turret.infiniteAmmo ? 'Турель '+(index+1)+' с конвейерной подачей'
      : `Турель ${index+1}: ${turret.ammo} из ${turret.maxAmmo} патронов`);
  }
}
