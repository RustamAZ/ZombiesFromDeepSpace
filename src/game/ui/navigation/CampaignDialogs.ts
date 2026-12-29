import { languageSettings } from '../../data/settings/LanguageSettings';
import type { Delivery } from '../../systems/quests/QuestSystem';
import type { Campaign } from '../../systems/run/Campaign';
import { roomKinds, type RoomKind } from '../../systems/contracts/config';
import { icon } from '../components/gameIcons';
import { rewardButton } from '../rewardButton';
import type {InfoRoom} from '../../entities/infoTerminal/InfoTerminals';
import {roomGuide} from './roomGuide';
import './campaign.css';
import './roomGuide.css';

export const roomNames={
  ru:{arcade:'Игровая',canteen:'Столовая',ammoStorage:'Склад',greenhouse:'Оранжерея',cryoStorage:'Морозилка'},
  en:{arcade:'Arcade',canteen:'Canteen',ammoStorage:'Ammo storage',greenhouse:'Greenhouse',cryoStorage:'Freezer'}
};

export class CampaignDialogs {
  private readonly dialog=document.createElement('dialog');
  get isOpen(){return this.dialog.isConnected && this.dialog.open;}
  private show(body:string, guide=false){
    this.dialog.oncancel=null;
    this.dialog.className=guide?'run-panel room-guide':'run-panel';
    if(guide)this.dialog.setAttribute('aria-labelledby','room-guide-title');
    else this.dialog.removeAttribute('aria-labelledby');
    this.dialog.innerHTML=body;
    if(!this.dialog.isConnected)document.body.append(this.dialog);
    this.dialog.showModal();
    this.dialog.scrollTop=0;
  }
  dispose(){this.dialog.close();this.dialog.remove();}
  choose(unlocked:readonly string[],start:(kind?:RoomKind)=>void,replace:boolean){
    const lang=languageSettings.language,ru=lang==='ru';
    const options=roomKinds.map(k=>`<button data-room="${k}" aria-pressed="false" ${unlocked.includes(k)?'':'disabled'}>
      ${icon('core')}${roomNames[lang][k]}</button>`).join('');
    this.show(`<h2>${ru?'Новый забег':'New run'}</h2>
      <p>${ru?'Реакторная на борту. Можно добавить один открытый модуль.':'Reactor online. Choose up to one unlocked module.'}</p>
      <div class="run-modules"><button data-room="" aria-pressed="true">${icon('core')}${ru?'Только ядро':'Core only'}</button>${options}</div>
      ${replace
        ? `<p class="run-warning">${ru?'Новый забег заменит текущий. Опыт и открытые модули сохранятся.':'This will replace your current run. You keep your XP and unlocked modules.'}</p>`
        : `<p>${ru?'Зачищай планеты со значком куба, чтобы открывать модули.':'Clear planets marked with a cube to unlock modules.'}</p>`}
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
  delivery(job:Delivery,decide:(accepted?:boolean)=>void){
    const ru=languageSettings.language==='ru';
    const title=job.kind==='barrels'?(ru?'Перевезти бочки':'Barrel delivery')+' × '+job.count
      :job.kind==='cargo'?(ru?'Перевезти груз':'Cargo delivery')+' × '+job.count
      :job.kind==='alien'?(ru?'Пришелец и инкубатор':'Alien and incubator')
      :(ru?'Доставить пассажира':'Passenger transfer');
    this.show(`<h2>${title}</h2>
      <p>${job.hops?(ru?'Переходов между системами':'System jumps')+' · '+job.hops+' · '+(ru?'Выход':'Gate'):(ru?'Планета':'Planet')} <strong>${job.target}</strong></p>
      <div class="run-payment">${icon('coin')} +${job.reward}</div>
      <p class="run-warning">${ru?'Защищай всех на борту. Потеря груза или пассажира сорвёт доставку.':'Keep everyone and every crate safe. Any loss fails the delivery.'}</p>
      <footer><button class="back">${ru?'Отказаться':'Decline'}</button><button class="go">${ru?'Принять':'Accept'}</button></footer>`);
    this.dialog.oncancel=e=>{e.preventDefault();this.dialog.close();decide();};
    this.dialog.querySelector<HTMLButtonElement>('.back')!.onclick=()=>{this.dialog.close();decide(false);};
    this.dialog.querySelector<HTMLButtonElement>('.go')!.onclick=()=>{this.dialog.close();decide(true);};
  }

  confirmAbandon(yes:()=>void){
    const ru=languageSettings.language==='ru';
    this.show(`<h2>${ru?'Прервать задание?':'Abandon delivery?'}</h2>
      <p class="run-warning">${ru?'Вы уверены, что хотите прервать задание? После перелёта доставка будет отменена без награды.':'Are you sure? Jumping here cancels this delivery without payment.'}</p>
      <footer><button class="back">${ru?'Остаться':'Stay'}</button><button class="go">${ru?'Прервать и лететь':'Abandon and jump'}</button></footer>`);
    this.dialog.querySelector<HTMLButtonElement>('.back')!.onclick=()=>this.dialog.close();
    this.dialog.querySelector<HTMLButtonElement>('.go')!.onclick=()=>{this.dialog.close();yes();};
  }

  confirmTutorial(start:()=>void){
    const ru=languageSettings.language==='ru';
    this.show(`<h2>${ru?'Повторить обучение?':'Replay tutorial?'}</h2>
      <p class="run-warning">${ru?'Первый перелёт в обучении заменит сохранённый забег. До перелёта можно выйти без потери прогресса.':'Your first tutorial flight will replace your saved run. Until then you can leave without losing progress.'}</p>
      <footer><button class="back">${ru?'Назад':'Back'}</button><button class="go">${ru?'Обучение':'Tutorial'}</button></footer>`);
    this.dialog.querySelector<HTMLButtonElement>('.back')!.onclick=()=>this.dialog.close();
    this.dialog.querySelector<HTMLButtonElement>('.go')!.onclick=()=>{this.dialog.close();start();};
  }
  moduleInfo(kind:InfoRoom,first:boolean,resume:()=>void){
    const dialog=this.dialog;
    try {
      this.show(roomGuide(kind,first,languageSettings.language),true);
      const close=()=>{
        if(!dialog.open)return;
        dialog.close();
        resume();
      };
      dialog.oncancel=e=>{e.preventDefault();close();};
      dialog.querySelector<HTMLButtonElement>('.guide-close')!.onclick=close;
      dialog.querySelector<HTMLButtonElement>('.go')!.onclick=close;
      if(!this.isOpen || !dialog.offsetWidth || !dialog.offsetHeight || getComputedStyle(dialog).visibility!=='visible'){
        throw new Error('Room guide is not visible');
      }
      return true;
    } catch(error) {
      // An exception escaping Babylon's frame callback stops subsequent frames.
      dialog.close();
      console.error('Could not open room guide',kind,error);
      return false;
    }
  }

  private offerBonus(coins:number,claim:()=>Promise<boolean>){
    const ru=languageSettings.language==='ru';
    const amount=this.dialog.querySelector('strong.payment-amount')!;
    const button=rewardButton(ru?'×2 деньги за видео':'×2 cash for video',claim,()=>{
      amount.textContent='+'+2*coins;
      this.dialog.querySelector<HTMLButtonElement>('.go')!.focus();
    });
    this.dialog.querySelector('footer')!.prepend(button);
  }
  deliveryReward(coins:number,next:()=>void,claim:()=>Promise<boolean>){
    const ru=languageSettings.language==='ru';
    this.show(`<h2>${ru?'Доставка выполнена':'Delivery complete'}</h2>
      <div class="run-payment">${icon('coin')} <strong class="payment-amount">+${coins}</strong></div>
      <footer><button class="go">${ru?'Продолжить':'Continue'}</button></footer>`);
    this.dialog.oncancel=e=>e.preventDefault();
    this.dialog.querySelector<HTMLButtonElement>('.go')!.onclick=()=>{this.dialog.close();next();};
    this.offerBonus(coins,claim);
  }
  reward(result:NonNullable<ReturnType<Campaign['complete']>>,next:()=>void,prepare?:()=>Promise<void>,bonus?:()=>Promise<boolean>){
    const lang=languageSettings.language,ru=lang==='ru';
    this.show(`<h2>${ru?'Контракт выполнен':'Contract complete'}</h2>
      <p>${result.name} · ${ru?'Все волны отбиты':'All waves repelled'}</p>
      <div class="run-payment">${icon('coin')} <strong class="payment-amount">+${result.coins}</strong> ${icon('star')} +${result.xp} XP</div>
      ${result.module?`<p>${ru?'Предстоит зачистить модуль':'Inspect the abandoned module'} · <strong>${roomNames[lang][result.module]}</strong></p>`:''}
      <footer><button class="go">${result.module?(ru?'Пристыковаться':'Dock'):(ru?'Продолжить':'Continue')}</button></footer>`);
    this.dialog.oncancel=e=>e.preventDefault();
    const button=this.dialog.querySelector<HTMLButtonElement>('.go')!;
    const label=button.textContent;
    const proceed=()=>{this.dialog.close();next();};
    const ready=()=>{
      button.onclick=proceed;
      if(bonus && this.isOpen)this.offerBonus(result.coins,bonus);
    };
    if(!prepare){ready();return;}
    const load=async ()=>{
      button.disabled=true;
      button.textContent=ru?'Подготовка модуля…':'Preparing module…';
      try{
        await prepare();
        button.textContent=label;
        ready();
      }catch(error){
        console.error(error);
        button.textContent=ru?'Повторить загрузку':'Retry loading';
        button.onclick=load;
      }finally{button.disabled=false;}
    };
    void load();
  }
}
