import { Vector3, type Camera } from '@babylonjs/core';
import type { TutorialScenario, TutorialStep } from '../levels/tutorial/TutorialScenario';
import { tutorialRules } from '../levels/tutorial/rules';
import type { WaveCleanup } from '../systems/cleanup/WaveCleanup';
import type { shipAssistant } from './components/PlayerNotices';
import './tutorial.css';

const quests:Record<TutorialStep,[string,string]>={
  intro:['Кажется, на нас нападают! Пора очистить космос от этого мусора!','We’re under attack! Let’s clean up this space junk!'],
  shop:['Я подготовил турель для защиты ядра. Подойди к магазину турелей.','I’ve prepared a turret to defend the core. Go to the turret shop.'],
  takeKit:['Забери бесплатный комплект турели.','Pick up the free turret kit.'],
  install:['Наведи на жёлтую площадку и установи турель для защиты ядра.','Aim at a yellow pad and place the turret to defend the core.'],
  prepare:['Турель на месте! Готовь спрей. Корабль зомби уже близко.','Turret ready! Get your bubble sprayer out. The zombies are approaching.'],
  fight:['Защищай ядро! Стреляй по зомби вместе с турелью.','Defend the core! Help your turret shoot the zombies.'],
  selectVacuum:['Сколько же тут хлама! Выбери пылесос в третьем слоте.','What a mess! Select the vacuum in slot 3.'],
  collect:['Отлично! Теперь собери мусор. Удерживай кнопку стрельбы.','Great! Hold fire to vacuum up the debris.'],
  open:['Супер! Пора выкинуть хлам. Подойди к шлюзу и открой дверь.','Nice! Walk up to the airlock and open the door.'],
  unload:['Направь пылесос внутрь шлюза и выгрузи мусор.','Aim inside the airlock and empty the vacuum.'],
  close:['Отойди от проёма и дай шлюзу закрыться.','Step back and let the airlock close.'],
  eject:['А теперь смело жми кнопку «Сброс»!','Now press the Eject button!'],
  buyAmmo:[`Монеты на припасы (+${tutorialRules.supplyCoins}). Купи ящик патронов для нашей турели.`,`Here are ${tutorialRules.supplyCoins} coins. Buy an ammo crate for our turret.`],
  takeAmmo:['Подними ящик с патронами.','Pick up the ammo crate.'],
  deliver:['Отнеси ящик к первой турели и положи рядом с ней.','Carry the crate to your first turret and set it down beside it.'],
  buyTurret:['Давай купим и установим вторую турель!','Let’s buy and install another turret!'],
  takeSecond:['Забери новый комплект из магазина.','Pick up your new turret kit.'],
  installSecond:['Установи вторую турель на свободной жёлтой площадке.','Place the second turret on an empty yellow pad.'],
  selectHammer:['Кажется, они сломали дверь! Выбери молоток во втором слоте.','They broke the door! Select the hammer in slot 2.'],
  repair:['Подойди к проёму и ударь молотком по голограмме двери.','Move closer and hit the door hologram with your hammer.'],
  navigate:['Зомби уже в соседних системах! Открой карту за ядром.','Zombies have reached nearby systems! Open the map behind the core.']
};

export class TutorialHud {
  private readonly progress=document.createElement('div');
  private readonly arrow=document.createElement('div');
  private readonly local=Vector3.Zero();
  private last?:TutorialStep;
  private ru?:boolean;
  constructor(private readonly root:HTMLElement,private readonly assistant:ReturnType<typeof shipAssistant>){
    this.progress.className='quest-progress';
    this.progress.setAttribute('role','progressbar');
    this.progress.hidden=true;
    this.progress.innerHTML='<i></i><strong></strong>';
    root.querySelector('.ut-wave')!.append(this.progress);
    this.arrow.className='quest-arrow';
    this.arrow.hidden=true;
    root.append(this.arrow);
  }

  update(scenario:TutorialScenario,cleanup:WaveCleanup,ru:boolean,camera:Camera,target?:Vector3){
    const step=scenario.step!;
    if(this.last!==step || this.ru!==ru){
      this.last=step;
      this.ru=ru;
      this.assistant.element.dataset.quest=ru?'Задание':'Quest';
      this.assistant.say(quests[step][ru?0:1]);
      this.root.dataset.prompt=scenario.slotPrompt ?? '';
      this.progress.hidden=step!=='collect';
      this.progress.setAttribute('aria-label',ru?'Уборка':'Cleanup');
      this.progress.setAttribute('aria-valuemax',String(cleanup.threshold));
    }
    if(!this.progress.hidden){
      const value=String(Math.min(cleanup.threshold,cleanup.percent));
      if(this.progress.getAttribute('aria-valuenow')!==value){
        this.progress.setAttribute('aria-valuenow',value);
        this.progress.style.setProperty('--clean',Number(value)/cleanup.threshold*100+'%');
        this.progress.lastElementChild!.textContent=value+' / '+cleanup.threshold+'%';
      }
    }
    if(this.arrow.hidden===!!target)this.arrow.hidden=!target;
    if(!target)return;
    Vector3.TransformCoordinatesToRef(target,camera.getViewMatrix(),this.local);
    const {x,y,z}=this.local,m=camera.getProjectionMatrix().m;
    const dx=z>0?x*m[0]/z:(x<0?-2:2),dy=z>0?-y*m[5]/z:0;
    const factor=Math.max(1,Math.abs(dx)/.82,Math.abs(dy)/.58);
    const angle=factor===1?0:Math.atan2(-dx*16/9,dy);
    this.arrow.style.left=50+50*dx/factor+'%';
    this.arrow.style.top=50+50*dy/factor+'%';
    this.arrow.style.transform='translate(-50%,-100%) rotate('+angle+'rad)';
  }

  dispose(){
    this.arrow.remove();
    this.progress.remove();
    delete this.assistant.element.dataset.quest;
    delete this.root.dataset.prompt;
  }
}
