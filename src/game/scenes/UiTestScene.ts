import { storageConfig } from '../rooms/variants/ammoStorage/config';
import { greenhouseConfig } from '../rooms/variants/greenhouse/config';
import { cryoConfig } from '../rooms/variants/cryoStorage/config';
import { canteenConfig } from '../rooms/variants/canteen/config';
import { gameDialogs } from '../ui/components/GameDialogs';
import { coreConfig } from '../entities/core/config';
import { languages, type Language } from '../data/settings/LanguageSettings';
import { hudTexts } from '../data/localization/hudTexts';
import { healthBar } from '../ui/components/GameControls';
import { icon } from '../ui/components/gameIcons';
import { turretPanel } from '../ui/components/TurretPanel';
import { effectBar,shipAssistant } from '../ui/components/PlayerNotices';
import { previewActions } from './UiTestActions';
import { bindHudStyle,hudLayout,translateHud } from '../ui/components/HudLayout';
import { thumbstick } from '../ui/mobile/Thumbstick';
import { bindInventorySlot } from '../ui/EquipmentHud';

const items=[
  {id:'blaster'},
  {id:'hammer'},
  {id:'vacuum'},
  {id:'pumpkin',count:3},
  {id:'burger',count:1}
] as const;

const messages=['reload','clean','repair','cook'] as const;

// Isolated HUD preview. Controls only change this instance and never write settings or progress.
export class UiTestScene {
  private readonly root:HTMLElement;
  private readonly events=new AbortController();

  constructor(private readonly frame:HTMLElement,close:()=>void) {
    frame.classList.add('testing-ui');
    const root=this.root=hudLayout(frame,this.events.signal);
    let t=hudTexts.ru;
    root.classList.add('ui-test');
    root.setAttribute('aria-label','ui-test');
    const [coins,xp]=root.querySelectorAll('.ut-wallet b');
    coins.textContent='125';
    xp.textContent='1 840';
    root.querySelector('.ut-wave-row strong span:last-child')!.textContent='2 / 7';
    root.querySelector('.ut-enemies span:last-child')!.textContent='20';
    root.querySelector('.ut-wave b')!.textContent='00:24';
    root.insertAdjacentHTML('beforeend',`
      <div class="ut-aim" aria-hidden="true"></div>
      <div class="ut-inventory" role="group" data-label="inventory">
        ${items.map((item,i)=>`<button type="button" data-title="${item.id}" data-label="${item.id}" aria-keyshortcuts="${i+1}">
          ${icon(item.id)}<kbd>${i+1}</kbd>${'count' in item?`<b>${item.count}</b>`:''}</button>`).join('')}
      </div>
      <div class="ut-compare" role="group" data-label="hudStyle">
        <button data-preview-style="classic" data-label="classicHud" data-title="classicHud">A</button>
        <button data-preview-style="ship" data-label="shipHud" data-title="shipHud">B</button>
      </div>
      <div class="ut-tools" role="group" data-label="testHealth">
        <button data-label="decrease">−</button><span>HP</span><button data-label="increase">+</button>
      </div>`);

    let hp=80;
    const player=healthBar('heart','player',hp,100);
    root.querySelector('.ut-player')!.prepend(player.element);
    root.querySelector('.ut-wave')!.prepend(healthBar('core','core',coreConfig.maxHealth*.8,coreConfig.maxHealth).element);
    let message=0;
    const nextMessage=()=>{
      if(root.querySelector('dialog[open]') || document.hidden)return;
      message=(message+1)%messages.length;
      assistant.say(t[messages[message]]);
    };
    const assistant=shipAssistant(()=>{
      nextMessage();
      clearInterval(timer);
      timer=window.setInterval(nextMessage,9000);
    });
    let timer=window.setInterval(nextMessage,9000);
    this.events.signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
    const effects=effectBar([
      {id:'ammoSoda',waves:3,bonus:storageConfig.soda.bonusPercent},
      {id:'orangeSoda',waves:2,bonus:greenhouseConfig.soda.bonusPercent},
      {id:'frostCola',waves:1,bonus:cryoConfig.frostCola.bonusPercent},
      {id:'cola',waves:3,bonus:canteenConfig.cola.bonusPercent},{id:'frost'}
    ],this.events.signal);
    const turrets=turretPanel([
      {name:'reactor',slots:[1,.75,.32,.6,0,'locked']},
      {name:'canteen',slots:[.9,.15,1,.7]},
      {name:'storage',slots:[1,1]},
      {name:'greenhouse',slots:[1,0,.8,'locked']},
      {name:'freezer',slots:[.48,.65,1,.85]},
      {name:'arcade',slots:[1,'locked']}
    ],this.events.signal);
    root.prepend(thumbstick('moveStick',this.events.signal).surface,thumbstick('fireStick',this.events.signal).surface);
    root.append(assistant.element,effects.element,turrets.element);
    const renderActions=previewActions(root);
    const [minus,plus]=root.querySelectorAll<HTMLButtonElement>('.ut-tools button');
    const changeHealth=(delta:number)=>{
      hp=Math.min(100,Math.max(0,hp+delta));
      player.set(hp);
      minus.disabled=hp===0;
      plus.disabled=hp===100;
    };
    minus.onclick=()=>changeHealth(-10);
    plus.onclick=()=>changeHealth(10);

    const slots=root.querySelectorAll<HTMLButtonElement>('.ut-inventory button');
    const select=(index:number)=>{
      slots.forEach((slot,i)=>slot.setAttribute('aria-pressed',String(i===index)));
    };
    select(0);
    slots.forEach((slot,i)=>bindInventorySlot(slot,()=>select(i)));

    const {settings,exit}=gameDialogs(root.classList.contains('touch'),{sound:75,music:55,sensitivity:80},true);
    settings.querySelector<HTMLButtonElement>('[data-continue]')!.onclick=()=>settings.close();
    settings.querySelector<HTMLButtonElement>('[data-menu]')!.onclick=()=>{ settings.close(); exit.showModal(); };
    exit.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick=()=>exit.close();
    exit.querySelector<HTMLButtonElement>('[data-exit]')!.onclick=close;
    root.querySelector<HTMLButtonElement>('[data-icon=gear]')!.onclick=()=>settings.showModal();
    root.querySelector<HTMLButtonElement>('[data-icon=exit]')!.onclick=()=>exit.showModal();
    window.addEventListener('keydown',e=>{
      if(settings.open || exit.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey)return;
      if(e.key==='Escape'){
        e.preventDefault();
        settings.showModal();
      }else if(slots[Number(e.key)-1])select(Number(e.key)-1);
    },{signal:this.events.signal});
    root.append(settings,exit);
    bindHudStyle(root,'ship');
    const language=settings.querySelector('select')!;
    const translate=(code:Language)=>{
      language.value=code;
      t=translateHud(root,code);
      effects.translate(t);
      renderActions(t);
      turrets.translate(t);
      assistant.say(t[messages[message]]);
    };
    language.onchange=()=>translate(languages[language.selectedIndex].code);
    translate('ru');
  }

  dispose() {
    this.events.abort();
    this.root.remove();
    this.frame.classList.remove('testing-ui');
  }
}
