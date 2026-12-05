import type { TurretDeployment } from '../scenes/workshop/TurretDeployment';

export class TurretVisibilityHud {
  private readonly root=document.createElement('section');
  private lastText='';

  constructor(private readonly workshop:TurretDeployment) {
    this.root.className='turret-visibility-hud';
    document.querySelector('#workshop')!.append(this.root);
    this.update();
  }

  update():void {
    const {simple,hidden,full}=this.workshop.visualCounts;
    const text=`Турели: простых ${simple} · невидимых ${hidden} · полных ${full}`;
    if(text===this.lastText)return;
    this.lastText=text;
    this.root.textContent=text;
  }

  dispose():void { this.root.remove(); }
}
