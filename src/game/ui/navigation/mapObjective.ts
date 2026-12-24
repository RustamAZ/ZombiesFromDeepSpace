import type { CampaignActions } from './CampaignActions';
import { roomNames } from './CampaignDialogs';
import { icon } from '../components/gameIcons';

function objective(actions:CampaignActions,ru:boolean){
  const {campaign, tutorialDestination, transferCount}=actions;
  const {quests,travel,recovery}=campaign;
  const job=quests.current;
  if(tutorialDestination)return {title:ru?'Обучение':'Training',detail:ru?'Первый перелёт':'First flight',target:tutorialDestination.name};
  if(job){
    if(quests.inAmbush)return {title:ru?'Засада':'Ambush',detail:ru?'Уничтожь зомби из бочек':'Defeat the zombies from the barrels'};
    const cargo=job.kind==='barrels'?(ru?'бочки':'barrels'):(ru?'ящики':'crates');
    const title=job.kind==='barrels'?(ru?'Доставка бочек':'Barrel delivery')+' × '+job.count
      :job.kind==='alien'?(ru?'Пришелец и инкубатор':'Alien and incubator')
      :job.kind==='cargo'?(ru?'Доставка груза':'Cargo delivery')+' × '+job.count:(ru?'Пассажир':'Passenger');
    const count=' · '+transferCount+'/'+job.count;
    const goal=job.hops ? (ru?'Выход ':'Gate ')+job.target+' · '+job.hops+
      (ru?(job.hops===1?' прыжок':' прыжка'):(job.hops===1?' jump':' jumps'))
      : (ru?'Планета ':'Planet ')+job.target;
    const detail={
      offer:ru?'Предложение у грузового шлюза':'Visit the cargo hatch for an offer',
      boarding:job.kind==='alien'?(ru?'Прими обоих на борт':'Bring both aboard')+count:
        job.kind==='passenger'?(ru?'Впусти пассажира':'Let the passenger board'):(ru?'Погрузи ':'Load ')+cargo+count,
      unloading:job.kind==='passenger'||job.kind==='alien'?(ru?'Пропусти пассажира в челнок':'Let the passenger leave'):(ru?'Выгрузи ':'Unload ')+cargo+count,
      transit:goal
    }[job.phase];
    return {title,detail,target:job.phase==='transit'?job.target:undefined,reward:job.reward};
  }
  if(recovery)return {title:ru?'Новый модуль':'New module',detail:(ru?'Зачисти отсек · ':'Secure the room · ')+roomNames[ru?'ru':'en'][recovery.kind]};
  if(campaign.active)return {title:ru?'Защита корабля':'Ship defense',detail:(ru?'Отбей волны · ':'Repel waves · ')+travel.current.name};
  if(quests.state.signal)return {title:ru?'Неизвестный сигнал':'Unknown signal',detail:ru?'Проверь сигнал':'Investigate',target:quests.state.signal};
  return {title:ru?'Свободный полёт':'Free flight',detail:ru?'Выбери следующую планету':'Choose your next planet'};
}

export function mapObjective(actions:CampaignActions,ru:boolean,focus:(name:string)=>void){
  const {title,detail,target,reward}=objective(actions,ru);
  const strip=document.createElement('button');
  strip.className='nav-objective';
  strip.disabled=!target;
  if(target)strip.onclick=()=>focus(target);
  strip.innerHTML=`<b>◆</b><span><small>${ru?'Текущее задание':'Objective'}</small>${title}</span>
    <strong>${detail}${target && reward===undefined?' · '+target:''}</strong>
    ${reward!==undefined?`<em>${icon('coin')} +${reward}</em>`:''}${target?'<b>›</b>':''}`;
  return strip;
}
