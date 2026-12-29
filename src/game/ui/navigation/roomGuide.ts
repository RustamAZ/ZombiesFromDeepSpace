import type { Language } from '../../data/settings/LanguageSettings';
import type { InfoRoom } from '../../entities/infoTerminal/InfoTerminals';
import sockets from '../../levels/thirdLevel/reactorSockets.json';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import { arcadeConfig } from '../../rooms/variants/arcade/config';
import { canteenConfig } from '../../rooms/variants/canteen/config';
import { cryoConfig } from '../../rooms/variants/cryoStorage/config';
import { greenhouseConfig } from '../../rooms/variants/greenhouse/config';
import { icon } from '../components/gameIcons';
import { guideArt, type GuideIcon } from './guideArt';

type Step = [art: GuideIcon, caption: string];
type Equipment = [...Step, count: number];
interface Guide {
  title: string;
  description: string;
  heading: string;
  sequences: Step[][];
  drink?: [art: GuideIcon, name: string, effect: string];
  equipment: Equipment[];
}

function content(kind: InfoRoom, language: Language): Guide {
  const t = (ru: string, en: string) => language === 'ru' ? ru : en;
  const pads = (count: number): Equipment => ['pad', t('Слот под турель','Turret pad'), count];
  const machine = (art: GuideIcon): Equipment => [art, t('Автомат с газировкой','Soda machine'), 1];
  if (kind === 'greenhouse') {
    const { planter } = greenhouseConfig;
    return {
      title: t('Оранжерея','Greenhouse'),
      description: t(
        'Сорви спелую тыкву и брось в толпу зомби. Следующая вырастет сама. Если зомби сломают грядку с плодом, он взорвётся. Грядку можно починить за деньги.',
        'Pick a ripe pumpkin and throw it into a crowd. Another will grow on its own. If zombies break a bed with fruit on it, the fruit explodes. Pay to repair broken beds.'),
      heading: t('Цикл выращивания','Growth cycle'),
      sequences: [[['coin', t('Ремонт','Repair')+' · '+planter.repairPrice+' $'], ['sprout', t('Росток','Sprout')],
        ['young', t('Завязь','Young')+' · '+planter.formingAfter+' '+t('волна','wave')],
        ['pumpkin', t('Спелая','Ripe')+' · '+planter.ripeAfter+' '+t('волны','waves')]]],
      drink: ['orangeSoda', t('Апельсиновый лимонад','Orange soda'), '+'+greenhouseConfig.soda.bonusPercent+t('% к урону спрея','% spray damage')],
      equipment: [['bed',t('Грядка','Planting bed'),planter.initialAges.length], machine('orangeMachine'), pads(greenhouseConfig.turretLimit)]
    };
  }
  if (kind === 'cryoStorage') {
    const cold = cryoConfig.enemies;
    return {
      title: t('Морозильная камера','Freezer'),
      description: t(
        'В бою генератор замораживает зомби. Холод замедляет и ранит тебя, так что заряди турели заранее. Если генератор сломают, враги оттают. Почини его молотком между волнами.',
        'The generator freezes zombies during attacks. The cold slows and hurts you too, so reload turrets in advance. If the generator breaks, enemies thaw at once. Repair it with your hammer between waves.'),
      heading: t('Скорость зомби на холоде','Zombie speed in the cold'),
      sequences: [[['zombie',t('Вход','Entry')+' · 100%'],['chill',cold.lightSeconds+t(' с · ','s · ')+Math.round(cold.lightSpeed*100)+'%'],
        ['frostbite',cold.mediumSeconds+t(' с · ','s · ')+Math.round(cold.mediumSpeed*100)+'%'],['frozen',cold.iceSeconds+t(' с · лёд','s · frozen')]]],
      drink: ['frostCola',t('Морозная кола','Frost Cola'),'+'+cryoConfig.frostCola.bonusPercent+t('% к скорости бега','% run speed')],
      equipment: [['generator',t('Генератор холода','Cryo generator'),1], machine('blueMachine'), pads(cryoConfig.turretLimit)]
    };
  }
  if (kind === 'canteen') {
    const { burger, kiosk } = canteenConfig;
    const heal = burger.maxHealingFillings * burger.healPercent;
    const payout = kiosk.fillings.length * kiosk.coinsPerLayer;
    return {
      title: t('Столовая','Canteen'),
      description: t(
        'Пешие зомби петляют между стойками, а турели стреляют поверх них. Между атаками собери бургер из двух булочек и начинки. Съешь его для лечения или повтори заказ и продай бургер в окне выдачи.',
        'Walkers zigzag around the counters while turrets fire over them. Between attacks, stack fillings between two buns. Eat the burger to heal or match the order and sell it at the window.'),
      heading: t('Как использовать бургер','How to use a burger'),
      sequences: [[['burger',t('Съесть','Eat')],['heart',t('До +','Up to +')+heal+'% HP']],
        [['kiosk',t('Продать','Sell')],['coin',t('До ','Up to ')+payout]]],
      drink: ['cola',t('Вишнёвая кола','Cherry cola'),'+'+canteenConfig.cola.bonusPercent+t('% к макс. HP','% max HP')],
      equipment: [['burger',t('Бургер за волну','Burger per wave'),1], ['kiosk', t('Окно выдачи','Order window'),1], machine('redMachine'), pads(canteenConfig.turretLimit)]
    };
  }
  if (kind === 'ammoStorage') {
    return {
      title: t('Склад боеприпасов','Ammo storage'),
      description: t(
        'Одна турель уже на месте. Пока работает конвейер, патроны у обеих турелей склада бесконечны. Купи на верстаке баррикады для защиты пандусов и пульта. Конвейер чини молотком.',
        'One turret is already installed. The conveyor supplies both storage turrets with unlimited ammo. Buy barricades at the workbench to block the ramps and guard the controls. Repair the conveyor with your hammer.'),
      heading: t('Оборона склада','Defending the depot'),
      sequences: [[['conveyor',t('Конвейер','Conveyor')],['ammo',t('∞ патронов','∞ ammo')]],
        [['bench',t('Верстак','Workbench')],['barricade',t('Баррикада','Barricade')]]],
      drink: ['ammoSoda',t('Зелёная газировка','Green soda'),'+'+storageConfig.soda.bonusPercent+t('% патронов в турелях и ящиках','% turret and box capacity')],
      equipment: [['conveyor',t('Конвейер','Conveyor'),1], ['bench',t('Верстак','Workbench'),1], machine('greenMachine'), pads(storageConfig.turretLimit)]
    };
  }
  if (kind === 'arcade') {
    return {
      title: t('Игровая комната','Arcade'),
      description: t(
        'Садись за центральную пушку и стреляй очередями. В паузах энергия восстанавливается. Если потратишь всю энергию, пушка перегреется. Между атаками лови игрушки для своей коллекции.',
        'Mount the central cannon and fire in bursts. Energy recharges between bursts. Using it all overheats the gun. Between attacks, win toys for your collection in the claw machine.'),
      heading: t('Бой и отдых','Combat and downtime'),
      sequences: [[['cannon',t('Сядь за пушку','Take the controls')], ['zombie',t('Отбей атаку','Repel the attack')]],
        [['claw',t('Поймай игрушку','Grab a toy')], ['plush',t('Собери их всех!','Collect them all!')]]],
      equipment: [['cannon',t('Ручная пушка','Manned cannon'),1], ['claw',t('Хваталка','Claw machine'),1],
        ['plush',t('Место для трофея','Trophy slot'),arcadeConfig.claw.slotCount], pads(arcadeConfig.turretLimit)]
    };
  }
  if (kind === 'core') {
    return {
      title: t('Реакторная','Reactor room'),
      description: t(
        'Защищай ядро. Если оно разрушится, забег закончится. Покупай турели и пополняй боезапас. Между волнами выгружай мусор в шлюз и жми «Сброс». Выбирай маршрут на компьютере за ядром.',
        'Protect the central core. If it breaks, the run ends. Buy turrets and bring them ammo boxes. Between waves, vacuum debris, unload it into the airlock and press Eject. Set a course behind the core.'),
      heading: t('Оборона и уборка','Defence and cleanup'),
      sequences: [[['ammo',t('Принеси ящик','Bring ammo')],['autoGun',t('Заряди турель','Reload turret')]],
        [['vacuum',t('Собери мусор','Vacuum debris')],['airlock',t('Сбрось в шлюз','Eject waste')]]],
      equipment: [['core',t('Ядро','Core'),1],['terminal',t('Бортовой компьютер','Nav computer'),1],['airlock',t('Мусорный шлюз','Waste airlock'),1],pads(sockets.turretPads.length)]
    };
  }
  throw new Error('Unknown room guide '+(kind satisfies never));
}

export function roomGuide(kind: InfoRoom, first: boolean, language: Language) {
  const ru = language === 'ru';
  const guide = content(kind, language);
  const title = first ? (ru ? 'Поздравляем! Открыт новый модуль' : 'Congratulations! Module unlocked')
                      : (ru ? 'Справочник корабля' : 'Ship manual');
  const arrow = '<svg class="guide-arrow" viewBox="0 0 42 32" aria-hidden="true"><path d="M5 16H36M24 4L36 16 24 28" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const sequences = guide.sequences.map(steps => `<div class="guide-sequence">${steps.map(([art, label]) =>
    `<div class="guide-step">${guideArt(art)}<span>${label}</span></div>`).join(arrow)}</div>`).join('');
  const drink = guide.drink;
  return `<article class="guide-tips guide-${kind}">
    <header>
      <div class="guide-kicker">${icon('core')}${title}</div>
      <h2 id="room-guide-title">${guide.title}</h2>
      <button class="guide-close" aria-label="${ru?'Закрыть':'Close'}">${icon('close')}</button>
    </header>
    <p>${guide.description}</p>
    <section><h3>${guide.heading}</h3>
      <div class="guide-flow">${sequences}
        ${drink ? `<div class="guide-drink">${guideArt(drink[0])}<div>${drink[1]}<b>${drink[2]}</b></div></div>` : ''}
      </div>
    </section>
    <section><h3>${ru?'В комнате':'In this room'}</h3>
      <div class="guide-items">${guide.equipment.map(([art,label,count]) =>
        `<div><div>${guideArt(art)}<b>×${count}</b></div><span>${label}</span></div>`).join('')}
      </div>
    </section>
    <button class="go">${ru?'Понятно':'Got it'}</button>
  </article>`;
}
