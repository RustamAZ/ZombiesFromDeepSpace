import './arcade.css';

export class ArcadeHud {
  private root=document.createElement('div');
  private host=document.querySelector<HTMLElement>('#workshop')!;
  private readonly map:HTMLElement;
  private readonly dots:HTMLElement[]=[];
  private stick:HTMLElement;
  private button:HTMLElement;
  private status:HTMLElement;
  private power:HTMLElement;
  private hp:HTMLElement;
  constructor(){
    this.root.className='arcade-ui';
    this.root.innerHTML=`
      <div class="arcade-leave">E &nbsp; Выйти</div>
      <div class="arcade-claw">
        <div class="arcade-stick"><i></i><b>W A S D</b></div>
        <div class="arcade-button"><i></i><b>ПРОБЕЛ</b></div>
        <div class="arcade-map"><i></i></div>
        <div class="arcade-status"></div>
      </div>
      <div class="arcade-bars">
        <div><b>ϟ</b><span><i></i></span></div>
        <div><b>♥</b><span><i></i></span></div>
      </div>`;
    this.map=this.root.querySelector('.arcade-map')!;
    this.stick=this.root.querySelector('.arcade-stick i')!;
    this.button=this.root.querySelector('.arcade-button i')!;
    this.status=this.root.querySelector('.arcade-status')!;
    this.power=this.root.querySelector('.arcade-bars i')!;
    this.hp=this.root.querySelector('.arcade-bars div:last-child i')!;
    this.root.hidden=true;
    this.host.append(this.root);
  }
  show(mode?:'pilot'|'claw'){
    this.root.hidden=!mode;
    this.host.classList.toggle('arcade-playing',!!mode);
    this.root.dataset.mode=mode ?? '';
  }
  meters(charge:number,health:number,hot:boolean){
    this.power.style.width=charge*100+'%';
    this.hp.style.width=health*100+'%';
    this.power.parentElement!.classList.toggle('is-hot',hot);
  }
  grab(x:number,z:number,pressed:boolean,text:string,px?:number,pz?:number){
    const map=this.map;
    map.hidden=px===undefined;
    if(px!==undefined && pz!==undefined){
      map.style.setProperty('--claw-x',50+px*42+'%');
      map.style.setProperty('--claw-z',46+pz*59+'%');
    }
    this.stick.style.transform='translate('+x*23+'%,'+(-z*21)+'%) rotate('+x*16+'deg)';
    this.button.classList.toggle('pressed',pressed);
    if(this.status.textContent!==text)this.status.textContent=text;
  }
  markToy(i:number,p:{x:number;y:number;z:number}){
    if(!this.dots[i]){
      this.dots[i]=document.createElement('span');
      this.map.append(this.dots[i]);
    }
    const dot=this.dots[i];
    dot.style.left=50+p.x*42+'%';
    dot.style.top=46+p.z*59+'%';
    dot.style.opacity=String(Math.max(.32,p.y-1.08));
  }
  dispose(){this.show();this.root.remove();}
}
