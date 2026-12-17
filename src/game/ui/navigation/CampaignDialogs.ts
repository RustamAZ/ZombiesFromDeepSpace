import { languageSettings } from '../../data/settings/LanguageSettings';
import type { Campaign } from '../../systems/run/Campaign';
import { roomKinds, type RoomKind } from '../../systems/contracts/config';
import { icon } from '../components/gameIcons';
import './campaign.css';

export const roomNames={
  ru:{arcade:'Игровая',canteen:'Столовая',ammoStorage:'Склад',greenhouse:'Оранжерея',cryoStorage:'Морозилка'},
  en:{arcade:'Arcade',canteen:'Canteen',ammoStorage:'Ammo storage',greenhouse:'Greenhouse',cryoStorage:'Freezer'}
};

export class CampaignDialogs {
  private readonly dialog=document.createElement('dialog');
  get isOpen(){return this.dialog.open;}
  private show(body:string){
    this.dialog.className='run-panel';
    this.dialog.innerHTML=body;
    document.body.append(this.dialog);
    this.dialog.showModal();
  }
  dispose(){this.dialog.remove();}
  choose(unlocked:readonly string[],start:(kind?:RoomKind)=>void){
    const lang=languageSettings.language,ru=lang==='ru';
    const options=roomKinds.map(k=>`<button data-room="${k}" aria-pressed="false" ${unlocked.includes(k)?'':'disabled'}>
      ${icon('core')}${roomNames[lang][k]}</button>`).join('');
    this.show(`<h2>${ru?'Новый забег':'New run'}</h2>
      <p>${ru?'Реакторная на борту. Можно добавить один открытый модуль.':'Reactor online. Choose up to one unlocked module.'}</p>
      <div class="run-modules"><button data-room="" aria-pressed="true">${icon('core')}${ru?'Только ядро':'Core only'}</button>${options}</div>
      <p>${ru?'Зачищай планеты со значком куба, чтобы открывать модули.':'Clear planets marked with a cube to unlock modules.'}</p>
      <footer><button class="back">${ru?'Назад':'Back'}</button><button class="go">${ru?'В полёт':'Launch'}</button></footer>`);
    let choice:RoomKind|undefined;
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-room]').forEach(button=>button.onclick=()=>{
      this.dialog.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      button.setAttribute('aria-pressed','true');
      choice=roomKinds.find(k=>k===button.dataset.room);
    });
    this.dialog.querySelector<HTMLButtonElement>('.back')!.onclick=()=>this.dialog.close();
    this.dialog.querySelector<HTMLButtonElement>('.go')!.onclick=()=>{this.dialog.close();start(choice);};
  }
  reward(result:NonNullable<ReturnType<Campaign['complete']>>,next:()=>void){
    const lang=languageSettings.language,ru=lang==='ru';
    this.show(`<h2>${ru?'Контракт выполнен':'Contract complete'}</h2>
      <p>${result.name} · ${ru?'Все волны отбиты':'All waves repelled'}</p>
      <div class="run-payment">${icon('coin')} +${result.coins} ${icon('star')} +${result.xp} XP</div>
      ${result.module?`<p>${ru?'Новый модуль на борту':'New module on board'} · <strong>${roomNames[lang][result.module]}</strong></p>`:''}
      <footer><button class="go">${ru?'Продолжить':'Continue'}</button></footer>`);
    this.dialog.oncancel=e=>e.preventDefault();
    this.dialog.querySelector<HTMLButtonElement>('.go')!.onclick=()=>{this.dialog.close();next();};
  }
}
