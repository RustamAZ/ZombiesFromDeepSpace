import type { PatternId } from '../../systems/contracts/armies/patterns';
import { scenarios, enemyKinds, type Attack, type ScenarioId } from '../../systems/contracts/config';

const titles:Record<PatternId,[string,string]>={
  drip:['01 · По одному','01 · One by one'],
  surf:['02 · Прибой','02 · Surf'],
  avalanche:['03 · Лавина','03 · Avalanche'],
  breach:['04 · Блиц','04 · Blitz'],
  bus:['05 · Последний автобус','05 · Last bus'],
  double:['06 · Двойной стук','06 · Double knock'],
  horde:['07 · Час пик','07 · Rush hour'],
  chefs:['08 · Обеденный час','08 · Lunch break'],
  air:['09 · Под потолком','09 · Overhead'],
  armor:['10 · Тяжёлая поступь','10 · Heavy steps'],
  classic:['11 · Сборная солянка','11 · Mixed bag'],
  aces:['12 · Штучная работа','12 · One of a kind'],
  siege:['13 · Два вышибалы','13 · Two bouncers'],
  overtake:['14 · Обгон','14 · Overtake'],
  canteen:['15 · Летучая кухня','15 · Flying kitchen'],
  cross:['16 · Сверху вниз','16 · Top down'],
  swarm:['17 · Слон и мошкара','17 · Elephant and gnats'],
  service:['18 · Второе блюдо','18 · Second course'],
  encore:['19 · Выход чемпиона','19 · Champion entrance'],
  vanguard:['20 · Капитан идёт первым','20 · Captain leads'],
  sandwich:['21 · Начинка','21 · Filling'],
  parade:['22 · Парад двойников','22 · Double parade'],
  late:['23 · А где все?','23 · Where is everyone?'],
  sync:['24 · Сбой расписания','24 · Off beat'],
  wreckers:['25 · Бригада сноса','25 · Demolition crew'],
  traffic:['26 · Пробка в столовой','26 · Canteen jam'],
  chairs:['27 · Музыкальные стулья','27 · Musical chairs'],
  diversion:['28 · Отвлекающий манёвр','28 · Diversion']
};

export function patternTitle(id:PatternId,ru:boolean){
  return titles[id][ru?0:1];
}

const briefing:Record<ScenarioId,[string,string,string,string]>={
  scouts:['Разведка','Scouts','Две волны пехоты, затем пара летунов.','Two waves of walkers, then two flyers.'],
  kitchen:['Полевая кухня','Field kitchen','За пехотой идут повара. Ищи укрытие.','Chefs follow the walkers. Find cover.'],
  invasion:['Вторжение','Invasion','Прибереги патроны для элиты в конце.','Save ammo for late elites.'],
  onslaught:['Натиск','Onslaught','Следи за воздухом между атаками танков.','Watch the skies between tank pushes.'],
  siege:['Осада','Siege','Готовь запас патронов до первой атаки.','Stock up before the first attack.'],
  champions:['Чемпионы','Champions','Каждая цель элитная.','Every target is elite.'],
  crowd:['Толпа','Crowd','Остерегайся обстрела из толпы.','Watch for ranged fire from the crowd.'],
  squad:['Отряд','Squad','Меняй цель при появлении летунов.','Switch targets when flyers arrive.'],
  column:['Колонна','Column','Не дай танкам прикрыть поваров.','Keep tanks away from chefs.'],
  armada:['Армада','Armada','Оставь боезапас на тяжёлый финал.','Save ammo for the heavy finish.'],
  breakers:['Прибой','Surf','Две пары зомби с долгой паузой.','Two pairs of walkers with a long break.'],
  snowball:['Лавина','Avalanche','Пачки растут, паузы короче. В конце летуны.','Growing packs, shorter breaks. Flyers arrive last.'],
  rush:['Блиц','Blitz','Самый сильный удар сразу у шлюза.','The first push hits hardest.'],
  quietBay:['Тихая бухта','Quiet bay','За первой парой сразу идёт вторая.','Expect pairs in quick succession.'],
  terminal:['Вокзал на краю галактики','Galactic terminal','Сбереги заряд для последнего автобуса.','Save a blast for the last bus.'],
  takeaway:['Кафе «На вынос»','Takeaway','Сначала обстрел, под конец налёт.','Ranged fire, then an air raid.'],
  heavyweight:['Гонки тяжеловесов','Heavyweight race','За элитным танком прилетит целый рой.','A swarm trails the elite tank.'],
  curtainCall:['Планета на бис','Planet encore','Чемпион то замыкает строй, то ведёт его.','The champion switches front and rear.'],
  monday:['Понедельник','Monday','После толпы жди опоздавшего.','Watch for a late straggler.'],
  airBridge:['Воздушный мост','Air bridge','Между налётами прячется элитный повар.','An elite chef hides between raids.'],
  demolition:['Бригада сноса','Demolition crew','За танками повара. Бей по тылу.','Chefs trail tanks. Hit the rear.'],
  rotation:['Смена караула','Changing guard','Чередуй цели. В финале четыре босса.','Switch targets. Four bosses finish.'],
  aftershock:['Повторный толчок','Aftershock','Ровный ритм собьётся перед лавиной.','The rhythm breaks before an avalanche.'],
  rushHour:['Час пик','Rush hour','Держи резерв на последнюю лавину.','Keep reserves for the final avalanche.'],
  skyConvoy:['Воздушный конвой','Air convoy','Летуны отвлекут от тяжёлой цели.','Flyers distract from the heavy target.'],
  ironFront:['Стальной фронт','Iron front','Танки проложат путь для обстрела.','Tanks clear a path for ranged fire.'],
  redAlert:['Красная тревога','Red alert','В финале каждый отряд вернётся в коронах.','Each squad returns as elites in the finale.']
};

export function armyBriefing({scenario}:Attack,ru:boolean){
  const copy=briefing[scenario];
  const packs=scenarios[scenario].waves.flat();
  const kinds=enemyKinds.filter(k=>packs.some(p=>p.roster[k]));
  const names=ru?{Zombie:'Зомби',ChefZombie:'Повара',FlyZombie:'Летуны',TankZombie:'Танки'}:
    {Zombie:'Walkers',ChefZombie:'Chefs',FlyZombie:'Flyers',TankZombie:'Tanks'};
  const composition=kinds.length<=2?kinds.map(k=>names[k]).join(' · '):
    scenario==='takeaway'?names.ChefZombie+' · '+names.FlyZombie:
    ru?'Смешанный состав':'Mixed forces';
  return {title:copy[ru?0:1],hint:copy[ru?2:3],composition};
}
