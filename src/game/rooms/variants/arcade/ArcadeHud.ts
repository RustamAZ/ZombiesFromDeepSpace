import './arcade.css';

export class ArcadeHud {
  private root=document.createElement('div');
  private host=document.querySelector<HTMLElement>('#workshop')!;
  private status:HTMLElement;
  private power:HTMLElement;
  private hp:HTMLElement;
  constructor(){
    this.root.className='arcade-ui';
    this.root.innerHTML=`
      <div class="arcade-leave">E &nbsp; Выйти</div>
      <div class="arcade-claw">
        <div class="arcade-keys">WASD · Движение<br>Пробел · Захват</div>
        <div class="arcade-status"></div>
      </div>
      <div class="arcade-bars">
        <div><b>ϟ</b><span><i></i></span></div>
        <div><b>♥</b><span><i></i></span></div>
      </div>`;
    this.status=this.root.querySelector('.arcade-status')!;
    this.power=this.root.querySelector('.arcade-bars i')!;
    this.hp=this.root.querySelector('.arcade-bars div:last-child i')!;
    this.root.hidden=true;
    this.host.append(this.root);
  }
  show(mode?:'pilot'|'claw'){
    this.root.hidden=!mode;
    this.host.classList.toggle('arcade-playing',!!mode);
    this.host.classList.toggle('claw-playing',mode==='claw');
    this.host.style.removeProperty('--claw-button-x');
    this.host.style.removeProperty('--claw-button-y');
    this.root.dataset.mode=mode ?? '';
  }
  touchTarget(x:number,y:number){
    this.host.style.setProperty('--claw-button-x',x*100+'%');
    this.host.style.setProperty('--claw-button-y',y*100+'%');
  }
  meters(charge:number,health:number,hot:boolean){
    this.power.style.width=charge*100+'%';
    this.hp.style.width=health*100+'%';
    this.power.parentElement!.classList.toggle('is-hot',hot);
  }
  grab(text:string){
    if(this.status.textContent!==text)this.status.textContent=text;
  }
  dispose(){this.show();this.root.remove();}
}
