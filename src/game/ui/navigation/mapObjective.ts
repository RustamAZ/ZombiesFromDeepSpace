import type { CampaignActions } from './CampaignActions';
import { roomNames } from './CampaignDialogs';
import { icon } from '../components/gameIcons';

function objective(actions:CampaignActions,ru:boolean){
  const {campaign, tutorialDestination, transferCount}=actions;
  const {quests,travel,recovery}=campaign;
  const job=quests.current;
  if(tutorialDestination)return {title:ru?'Обучение':'Training',detail:ru?'Первый перелёт':'First flight',target:tutorialDestination.name};
  if(job){
    const cargo=job.kind==='cargo';
    const title=cargo?(ru?'Доставка груза':'Cargo delivery')+' × '+job.count:(ru?'Пассажир':'Passenger');
    const count=' · '+transferCount+'/'+job.count;
    const goal=job.hops ? (ru?'Выход ':'Gate ')+job.target+' · '+job.hops+
      (ru?(job.hops===1?' прыжок':' прыжка'):(job.hops===1?' jump':' jumps'))
      : (ru?'Планета ':'Planet ')+job.target;
    const detail={
      offer:ru?'Предложение у грузового шлюза':'Visit the cargo hatch for an offer',
      boarding:cargo?(ru?'Погрузи ящики':'Load crates')+count:(ru?'Впусти пассажира':'Let the passenger board'),
      unloading:cargo?(ru?'Выгрузи ящики':'Unload crates')+count:(ru?'Открой шлюз для высадки':'Open the hatch for disembarkation'),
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
