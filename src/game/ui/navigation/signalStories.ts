import type { Language } from '../../data/settings/LanguageSettings';
import { signalKind, type DeliveryKind } from '../../systems/quests/QuestSystem';

const stories:Record<DeliveryKind,Record<Language,string>[]> = {
  alien:[
    {ru:'«◈ △ ∿ ✧» Переводчик молчит. Пришелец машет рукой и показывает на инкубатор.',en:'“◈ △ ∿ ✧” The translator is silent. An alien waves and points at an incubator.'},
    {ru:'«⊙ ◇ ⊙» Из челнока передали рисунок корабля, пассажира и пятнистого яйца.',en:'“⊙ ◇ ⊙” The shuttle sent a sketch of a ship, a passenger and a spotted egg.'},
    {ru:'«△ ✧ ○» Переводчик узнал одно слово. Кажется, это «подвезёте»!',en:'“△ ✧ ○” The translator caught one phrase. Sounds like “Got room?”'},
    {ru:'«✧ ∆ ≋» В эфире свист. В иллюминаторе пришелец обнимает инкубатор.',en:'“✧ ∆ ≋” A whistle comes over the radio. An alien hugs an incubator in the window.'},
    {ru:'«⊕ ○ ◈» К нам летит челнок. На стекле кто-то нарисовал яйцо и стрелку.',en:'“⊕ ○ ◈” A shuttle approaches. Someone drew an egg and an arrow on the glass.'}
  ],
  cargo:[
    {
      ru:'На шахтёрской станции сегодня праздник. Торт уже там, а весь ужин застрял у нас на складе!',
      en:'The miners are throwing a party. The cake made it, but dinner is still in our warehouse!'
    },
    {
      ru:'На маяке третью неделю едят кашу. Заберите со склада продукты, пока смотритель не съел ложку!',
      en:'Three weeks of porridge at the beacon. Please pick up the supplies before the keeper eats the spoon!'
    },
    {
      ru:'Наш складской робот перепутал адреса. Поможете вернуть поварам их продукты?',
      en:'Our warehouse bot mixed up the addresses. Can you get these supplies back to the cooks?'
    },
    {
      ru:'У нас на складе сломался холодильник. Кто возьмёт на борт свежие припасы?',
      en:'The cold room at our depot broke down. Anyone got room on board for fresh supplies?'
    },
    {
      ru:'Повар с орбитальной стройки заказал обед на всю бригаду. А у нашего курьера опять села батарейка.',
      en:'The orbital construction crew ordered lunch for everyone. Our delivery bot just ran out of juice. Again.'
    }
  ],
  barrels:[
    {ru:'На станции закончился сироп для лимонада. Переправите бочки соседям?',en:'The station ran out of lemonade syrup. Can you take these drums over?'},
    {ru:'У нас целая партия краски для нового ангара. Заберёте бочки?',en:'We have paint for the new hangar. Can you pick up the drums?'},
    {ru:'В оранжерее ждут питательную смесь. Бочки уже на борту челнока.',en:'The greenhouse needs plant food. The drums are on the shuttle.'},
    {ru:'Лунное кафе заказало какао в бочках. Видимо, у них большие кружки!',en:'The moon café ordered cocoa by the barrel. Those must be some big mugs!'},
    {ru:'Нужен попутный корабль для партии бочек. Поможете с доставкой?',en:'We need a ship to transport some drums. Can you help?'}
  ],
  passenger:[
    {
      ru:'Очередь за открытками оказалась длиннее моей пересадки. Рейс улетел, зато открытка красивая. Подвезёте?',
      en:'My flight left while I was picking out a postcard. At least I have a postcard now. Got room for one?'
    },
    {
      ru:'Лечу на слёт исследователей. Первое открытие уже есть. По субботам отсюда ничего не летает!',
      en:'I’m off to an explorers’ convention. First discovery of the trip? No flights out of here on Saturdays!'
    },
    {
      ru:'Дома меня ждёт космокот. Он уже три раза звонил и молча показывал пустую миску. Подбросите?',
      en:'My space cat is waiting at home. Three video calls so far, just a silent close-up of an empty bowl. Any chance of a lift?'
    },
    {
      ru:'Мне бы успеть на концерт поющих комет. Следующий через сто лет, а билет уже куплен!',
      en:'I’ve got a ticket to hear the singing comets. I can’t miss it. Their next show is in a hundred years!'
    },
    {
      ru:'Здесь так тихо, что мы с автопилотом начали играть в прятки. Теперь я его не могу найти. Подвезёте?',
      en:'It’s so quiet here I started playing hide-and-seek with the autopilot. Now I can’t find it. Can I hitch a ride?'
    }
  ]
};

export function signalStory(seed:number,language:Language,kind=signalKind(seed)){
  const variants=stories[kind];
  return variants[(seed>>>0)%variants.length][language];
}
