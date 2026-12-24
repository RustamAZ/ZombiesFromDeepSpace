import { languageSettings } from '../data/settings/LanguageSettings';
import { SoundPreview, clipIds, takes, type Clip, type PreviewEvent, type SoundBank } from '../systems/audio/SoundPreview';
import { icon, type GameIcon } from '../ui/components/gameIcons';
import '../ui/audioTest.css';

const labels:Record<Clip,[string,string]>={
  open:['Открытие двери','Door open'], close:['Закрытие двери','Door close'], step:['Бег по палубе','Running'],
  vacuum:['Пылесос','Vacuum'], blaster:['Бластер','Blaster'], turret:['Турель','Turret'],
  player:['Урон игроку','Player hurt'], zombie:['Урон зомби','Zombie hurt'], death:['Гибель зомби','Zombie death']
};
const icons:Partial<Record<Clip,GameIcon>>={
  open:'openDoor',close:'openDoor',vacuum:'vacuum',blaster:'blaster',turret:'turret',player:'heart',death:'skull'
};
function artwork(id: Clip){
  const key=icons[id];
  if(key)return icon(key);
  const path=id==='step'
    ? '<path fill="#ffc058" d="M12 12h24v22l19 8v9H8V32h4z"/><path d="M8 51h47v6H8zM13 21h16m-16 7h16" stroke="#122938" stroke-width="5"/>'
    : '<path fill="#8bd068" d="M10 6h44v42H41v10H21V48H10z"/><path d="M15 22h12v10H15zm22 0h12v10H37zM24 39h16v6H24z" fill="#192d3e"/>';
  return '<svg viewBox="0 0 64 64" aria-hidden="true">'+path+'</svg>';
}

export class AudioTestScene {
  private readonly root=document.createElement('section');
  private readonly controller=new AbortController();
  private readonly player=new SoundPreview(.62,(event,progress)=>this.display(event,progress));
  private current?: PreviewEvent;
  private readonly status: HTMLElement;
  private readonly wave: HTMLCanvasElement;
  private readonly index: 0|1;
  private readonly idle: string;

  constructor(frame:HTMLElement,close:()=>void){
    let english=false;
    const unsubscribe=languageSettings.subscribe(code=>{ english=code==='en'; });
    unsubscribe();
    this.index=english?1:0;
    const text=(ru:string,en:string)=>english?en:ru;
    this.idle=text('Выбери звук','Choose a sound');
    this.root.className='audio-test';
    this.root.lang=english?'en':'ru';
    this.root.innerHTML=`
      <header>
        <h1><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 16v8m8-16v24m8-29v34m8-26v18m8-14v10" stroke="currentColor" stroke-width="5"/></svg>
          ${text('Проверка звука','Sound check')}</h1>
        <button data-all>▶  ${text('Слушать всё','Play all')}</button>
        <button data-back>${text('В меню','Menu')}  ↗</button>
      </header>
      <div class="audio-options">
        <div role="group" aria-label="${text('Версия звуков','Sound version')}">
          <button data-bank="original" aria-pressed="false">${text('1 · Исходная','1 · Original')}</button>
          <button data-bank="soft" aria-pressed="false">${text('2 · Мягкая','2 · Soft')}</button>
          <button data-bank="cozy" aria-pressed="true">${text('3 · Корабль','3 · Ship')}</button>
        </div>
        <p></p>
      </div>
      <div class="audio-grid">${clipIds.map(id=>`
        <section data-clip="${id}">
          <h2>${artwork(id)}${labels[id][this.index]}</h2>
          <div>${takes.map(take=>`<button data-take="${take}" aria-label="${labels[id][this.index]} ${take}">${take}</button>`).join('')}
            <button data-series>▶  ${text('Серия','Series')}</button>
          </div>
        </section>`).join('')}
      </div>
      <footer>
        <button data-stop>■  ${text('Стоп','Stop')}</button>
        <span>${this.idle}</span>
        <div class="audio-wave"><canvas width="720" height="80"></canvas></div>
        <label>${text('Громкость','Volume')}<input type="range" min="0" max="100" value="62"></label>
      </footer>`;
    frame.append(this.root);
    this.status=this.root.querySelector('footer span')!;
    this.wave=this.root.querySelector('canvas')!;
    const slider=this.root.querySelector('input')!;
    slider.oninput=()=>this.player.setVolume(slider.valueAsNumber/100);
    let bank: SoundBank = 'cozy';
    const describeBank=()=>{
      this.root.querySelector('.audio-options p')!.textContent=bank==='cozy'
        ? text('Бег по палубе · 1–3 по кругу до «Стоп». «Серия» проиграет все три варианта по очереди.',
          'Running · 1–3 loop until Stop. Series plays all three versions in order.')
        : text('1–3 — отдельные дубли. В серии меняются порядок и скорость.',
          '1–3 play individual takes. A series varies order and speed.');
      const stepButtons=this.root.querySelectorAll<HTMLButtonElement>('[data-clip="step"] [data-take]');
      const names=english ? ['Soft soles','Deck','Springy boots'] : ['Мягкие','Палуба','Пружинки'];
      stepButtons.forEach((button,i)=>{
        button.textContent=(bank==='cozy'?'↻ ':'')+button.dataset.take;
        button.title=bank==='cozy'?names[i]:'';
      });
    };
    describeBank();
    this.root.onclick=event=>{
      const button=(event.target as Element).closest('button');
      if(!button)return;
      if(button.hasAttribute('data-back'))return close();
      if(button.hasAttribute('data-stop'))return this.player.stop();
      let id=button.closest<HTMLElement>('[data-clip]')?.dataset.clip as Clip|undefined;
      let take=takes.find(n=>String(n)===button.dataset.take);
      if (button.dataset.bank) {
        if (button.dataset.bank === bank) return;
        bank = button.dataset.bank === 'cozy' ? 'cozy' : button.dataset.bank === 'soft' ? 'soft' : 'original';
        describeBank();
        this.root.querySelectorAll('[data-bank]').forEach(el =>
          el.setAttribute('aria-pressed', String(el === button)));
        // While listening, compare this exact take at its natural speed.
        if (!this.current) return this.player.stop();
        ({id, take} = this.current);
      }
      void this.player.play(bank,id,take).catch(()=>{
        this.status.textContent=text('Ошибка звука. Попробуй ещё раз.','Audio failed. Try again.');
      });
      this.status.textContent=text('Загрузка…','Loading…');
    };
    const {signal}=this.controller;
    window.addEventListener('keydown',e=>{if(e.key==='Escape')close();},{signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.player.stop();},{signal});
  }

  private display(event?:PreviewEvent,progress=0){
    if(!event || event!==this.current){
      this.current=event;
      this.root.querySelectorAll('.sounding').forEach(el=>el.classList.remove('sounding'));
      this.status.textContent=event?labels[event.id][this.index]+' · '+event.take:this.idle;
      const ctx=this.wave.getContext('2d')!;
      ctx.clearRect(0,0,720,80);
      if(event){
        const card=this.root.querySelector('[data-clip="'+event.id+'"]')!;
        card.classList.add('sounding');
        card.querySelector('[data-take="'+event.take+'"]')!.classList.add('sounding');
        const samples=event.buffer.getChannelData(0);
        ctx.fillStyle='#73f6ed';
        for(let x=0;x<720;x+=6){
          let peak=0;
          for(let i=Math.floor(x*samples.length/720);i<(x+6)*samples.length/720;i++)
            peak=Math.max(peak,Math.abs(samples[i]));
          const h=Math.min(40,1+peak*70);
          ctx.fillRect(x,40-h,4,h*2);
        }
      }
    }
    this.wave.parentElement!.style.setProperty('--progress',progress*100+'%');
  }

  dispose(){
    this.controller.abort();
    this.player.dispose();
    this.root.remove();
  }
}
