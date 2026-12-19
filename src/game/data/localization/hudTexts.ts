import type { Language } from '../settings/LanguageSettings';

const ru={
  hudStyle:'Стиль HUD',classicHud:'A · Классика',shipHud:'B · Бортовой',
  leaveRun:'Текущий забег завершится.',training:'Полигон',battle:'Атака',prep:'Подготовка',win:'Победа!',cold:'Холод',vacant:'Свободно',lost:'Уничтожена',
  install:'Поставить',drop:'Положить',navigate:'Карта',use:'Действие',unload:'Выгрузить',launch:'Сброс',collect:'Убрать',add:'Взять',
  player:'Игрок',core:'Ядро',coins:'Монеты',experience:'Опыт',wave:'Волна',attackIn:'До атаки',
  remaining:'Осталось врагов',
  moveStick:'Движение',fireStick:'Стрельба',
  previousObject:'Предыдущий объект',nextObject:'Следующий объект',actions:'Действия',
  door:'Дверь',turret:'Турель №3',vending:'Автомат',bed:'Грядка',generator:'Генератор',pickup:'Ящик',pilot:'Кабина',
  level:'Ур. 2 · 0 / 50',ripe:'Плод созрел',broken:'Сломан',ammoBox:'Патроны',available:'Свободна',
  openDoor:'Открыть',fix:'Починить',refill:'Зарядить',upgrade:'Улучшить',buy:'Купить',harvest:'Собрать',take:'Поднять',enter:'Сесть',
  inventory:'Инвентарь',blaster:'Бластер',hammer:'Молоток',vacuum:'Пылесос',pumpkin:'Тыква',burger:'Бургер',
  testHealth:'Проверка здоровья',decrease:'Уменьшить здоровье',increase:'Увеличить здоровье',
  settings:'Настройки',close:'Закрыть',menu:'В меню',resume:'Продолжить',volume:'Громкость',
  unstuck:'Я застрял',unstuckHint:'Переместиться к центру комнаты',unstuckFailed:'Сейчас недоступно',
  mouse:'Чувствительность мыши',touch:'Чувствительность касания',graphics:'Упрощённая графика',
  language:'Язык интерфейса',exitTitle:'Выйти в меню?',reset:'Тестовые настройки сбросятся.',
  cancel:'Отмена',exit:'Выйти',
  assistant:'Бортовой ИИ',next:'Следующее сообщение',
  buyTurretsTip:'Покупай новые турели для защиты.',
  reloadTurretsTip:'Не забывай пополнять патроны для своих турелей.',
  protectCoreTip:'Защищай главное ядро корабля.',
  repairWallsTip:'Не забывай восстанавливать стены и прочие препятствия.',
  unlockRoomsTip:'Позже откроются новые комнаты для защиты корабля.',
  ammoNeeded:(number:number)=>`Турели №${number} нужны патроны!`,
  defendMe:'Защищай меня',levelShort:'Ур.',rangeHint:'Испытай снаряжение на манекенах.',
  full:'Установлено максимум турелей.',noSpace:'Нет места для установки.',kitPending:'Сначала установи комплект.',
  reload:'Турели №3 нужны патроны!',clean:'Подбери мусор в проходе.',
  repair:'Возьми молоток и почини дверь.',cook:'Попробуй собрать бургер в столовой.',
  effects:'Активные эффекты',ammoSoda:'Боезапас +30%',orangeSoda:'Урон героя +100%',
  frostCola:'Скорость +30%',cola:'Максимум HP +30%',frost:'Холод · Скорость −50%, −3 HP в секунду',
  turrets:'Турели',byRoom:'Турели по комнатам',readyCount:'Готовы',
  reactor:'Реакторная',canteen:'Столовая',storage:'Склад',greenhouse:'Оранжерея',freezer:'Морозилка',arcade:'Игровая',
  ready:'Готова',low:'Мало патронов',empty:'Нет патронов',locked:'Слот закрыт',slot:'Слот',
  count:(ready:number,total:number)=>`Готовы ${ready} из ${total}`,
  duration:(waves:number)=>{
    const form=new Intl.PluralRules('ru').select(waves);
    return waves+' '+(form==='one'?'волна':form==='few'?'волны':'волн');
  }
};

const en:typeof ru={
  leaveRun:'The current run will end.',training:'Practice',battle:'Attack',prep:'Prepare',win:'Victory!',cold:'Cold',vacant:'Vacant',lost:'Destroyed',
  install:'Place',drop:'Drop',navigate:'Map',use:'Use',unload:'Unload',launch:'Eject',collect:'Clean',add:'Take',
  player:'Player',core:'Core',coins:'Coins',experience:'Experience',wave:'Wave',attackIn:'Attack in',
  remaining:'Enemies remaining',
  moveStick:'Move',fireStick:'Fire',
  previousObject:'Previous object',nextObject:'Next object',actions:'Actions',
  door:'Door',turret:'Turret #3',vending:'Machine',bed:'Planter',generator:'Generator',pickup:'Crate',pilot:'Cockpit',
  level:'Lv. 2 · 0 / 50',ripe:'Ripe',broken:'Broken',ammoBox:'Ammo',available:'Available',
  openDoor:'Open',fix:'Repair',refill:'Reload',upgrade:'Upgrade',buy:'Buy',harvest:'Harvest',take:'Pick up',enter:'Enter',
  inventory:'Inventory',blaster:'Blaster',hammer:'Hammer',vacuum:'Vacuum',pumpkin:'Pumpkin',burger:'Burger',
  testHealth:'Test health',decrease:'Decrease health',increase:'Increase health',
  settings:'Settings',close:'Close',menu:'Main menu',resume:'Resume',volume:'Volume',
  unstuck:"I'm stuck",unstuckHint:'Move to the center of the room',unstuckFailed:'Unavailable right now',
  mouse:'Mouse sensitivity',touch:'Touch sensitivity',graphics:'Simplified graphics',
  hudStyle:'HUD style',classicHud:'A · Classic',shipHud:'B · Onboard',
  language:'Interface language',exitTitle:'Exit to menu?',reset:'Test settings will be reset.',
  cancel:'Cancel',exit:'Exit',
  assistant:'Ship AI',next:'Next message',
  buyTurretsTip:'Buy new turrets to defend your ship.',
  reloadTurretsTip:'Remember to reload your turrets.',
  protectCoreTip:'Protect the ship’s main core.',
  repairWallsTip:'Remember to repair walls and other barriers.',
  unlockRoomsTip:'You’ll unlock new rooms to strengthen your ship’s defenses.',
  ammoNeeded:number=>`Turret #${number} needs ammo!`,
  defendMe:'Defend me',levelShort:'Lv.',rangeHint:'Test your equipment on the dummies.',
  full:'Turret limit reached.',noSpace:'No space for placement.',kitPending:'Place the current kit first.',
  reload:'Turret #3 needs ammo!',clean:'Pick up the trash in the corridor.',
  repair:'Grab the hammer and fix the door.',cook:'Try making a burger in the canteen.',
  effects:'Active effects',ammoSoda:'Ammo capacity +30%',orangeSoda:'Player damage +100%',
  frostCola:'Speed +30%',cola:'Max HP +30%',frost:'Cold · Speed −50%, −3 HP per second',
  turrets:'Turrets',byRoom:'Turrets by room',readyCount:'Ready',
  reactor:'Reactor',canteen:'Canteen',storage:'Storage',greenhouse:'Greenhouse',freezer:'Freezer',arcade:'Arcade',
  ready:'Ready',low:'Low ammo',empty:'Out of ammo',locked:'Locked slot',slot:'Slot',
  count:(ready,total)=>`${ready} of ${total} ready`,
  duration:waves=>waves+(waves===1?' wave':' waves')
};

export const hudTexts={ru,en} satisfies Record<Language,typeof ru>;
export type HudText=typeof ru;
export type HudLabel=Exclude<keyof HudText,'count'|'duration'|'ammoNeeded'>;
