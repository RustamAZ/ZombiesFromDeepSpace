import type { EnemyKind } from '../../../entities/enemies/Enemy';

// One homogeneous group per cue. Pauses run from its last landing to the next group's first.
const group=(kind:EnemyKind)=>(count:number,pauseAfterSeconds=0,bosses=0,intervalSeconds=1)=>({
  kind,count,pauseAfterSeconds,bosses,intervalSeconds
});
const walkers=group('Zombie'), chefs=group('ChefZombie'), flyers=group('FlyZombie'), tanks=group('TankZombie');

// Atlas numbers are for lookup only. Planets refer to stable pattern names.
export const patterns={
  // 01 · По одному
  drip:[walkers(12,0,0,2)],
  // 02 · Прибой
  surf:[walkers(4,7),walkers(4,6),walkers(4)],
  // 03 · Лавина
  avalanche:[walkers(2,7),walkers(2,5),walkers(3,2),walkers(5)],
  // 04 · Блиц
  breach:[walkers(5,2),walkers(3,5),walkers(2,5),walkers(1,3),walkers(1)],
  // 05 · Последний автобус
  bus:[walkers(1,3),walkers(1,3),walkers(1,8),walkers(4,1),walkers(5)],
  // 06 · Двойной стук
  double:[walkers(2,2),walkers(2,5),walkers(2,2),walkers(2,5),walkers(2,2),walkers(2)],
  // 07 · Час пик
  horde:[walkers(5,1),walkers(5,1),walkers(5,1),walkers(5,1),walkers(3)],
  // 08 · Обеденный час
  chefs:[chefs(3,5),chefs(3,5),chefs(2,4),chefs(4)],
  // 09 · Под потолком
  air:[flyers(4,3),flyers(4,3),flyers(4,3),flyers(5)],
  // 10 · Тяжёлая поступь
  armor:[tanks(1,6),tanks(1,6),tanks(1,5),tanks(1,5),tanks(1)],
  // 11 · Сборная солянка
  classic:[walkers(3,4),chefs(2,3),flyers(2,3),tanks(1,3),walkers(2,3),chefs(2)],
  // 12 · Штучная работа
  aces:[walkers(1,6,1),flyers(1,5,1),chefs(1,7,1),tanks(1,0,1)],
  // 13 · Два вышибалы
  siege:[tanks(2,2),chefs(3,7),tanks(2,2),chefs(3)],
  // 14 · Обгон
  overtake:[tanks(1,2),walkers(3,6),tanks(1,2),walkers(3,4),tanks(1,2),walkers(3)],
  // 15 · Летучая кухня
  canteen:[chefs(3,3),flyers(4,4),chefs(3,3),flyers(4)],
  // 16 · Сверху вниз
  cross:[flyers(4,3),walkers(4,3),flyers(4,3),walkers(4)],
  // 17 · Слон и мошкара
  swarm:[tanks(1,3,1),flyers(3,4),flyers(3,4),flyers(3,3),flyers(3)],
  // 18 · Второе блюдо
  service:[walkers(4,3),chefs(2,3),chefs(2,5),walkers(4,2),chefs(2)],
  // 19 · Выход чемпиона
  encore:[walkers(3,3),chefs(2,4),flyers(3,7),tanks(1,0,1)],
  // 20 · Капитан идёт первым
  vanguard:[tanks(1,6,1),walkers(3,3),chefs(2,5),flyers(3)],
  // 21 · Начинка
  sandwich:[walkers(4,3),flyers(2,3),chefs(1,5,1),flyers(2,3),walkers(4)],
  // 22 · Парад двойников
  parade:[walkers(1,2),flyers(1,2),chefs(1,2),tanks(1,6),walkers(1,3,1),flyers(1,3,1),chefs(1,3,1),tanks(1,0,1)],
  // 23 · А где все?
  late:[walkers(5,1),chefs(3,2),tanks(2,3),flyers(4,6),walkers(1)],
  // 24 · Сбой расписания
  sync:[walkers(3,6),walkers(3,6),walkers(3,2),walkers(3)],
  // 25 · Бригада сноса
  wreckers:[tanks(2,3),chefs(2,3),walkers(5,4),tanks(1,2),chefs(2,1),walkers(3)],
  // 26 · Пробка в столовой
  traffic:[tanks(2,2),walkers(5,1),flyers(4,4),tanks(1,2),walkers(3,1),flyers(3)],
  // 27 · Музыкальные стулья
  chairs:[walkers(2,1),chefs(2,1),flyers(2,3),chefs(2,1),flyers(2,1),walkers(2,3),flyers(2,1),walkers(2,1),chefs(2)],
  // 28 · Отвлекающий манёвр
  diversion:[chefs(3,2),tanks(2,3),flyers(4,4),chefs(3,2),tanks(1,0,1)]
} as const;

export type PatternId=keyof typeof patterns;
