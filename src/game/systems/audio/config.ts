type EffectSettings = {
  group: string;
  gain: number;
  cooldownSeconds?: number;
  rangeMeters?: number;
};

type Tone = { wave: OscillatorType; start: number; end: number; duration: number; gain: number };
type SampleSettings = EffectSettings & {
  rates?: readonly number[];
  interruptGroup?: string;
  loop?: boolean;
  fromSeconds?: number;
  toSeconds?: number;
  fallback?: Tone;
};

// File names are relative to public/assets/audio.
function sample(file: string | readonly string[], label: string, settings: SampleSettings) {
  const files = typeof file === 'string' ? [file] : file;
  return { kind: 'sample' as const, files, label, ...settings };
}

function tone(label: string, settings: EffectSettings & Tone) {
  return { kind: 'tone' as const, label, ...settings };
}

function music(file: string, label: string, gain: number) {
  return { kind: 'music' as const, group: 'Музыка', file, label, gain };
}

const doorTone: Tone = { wave: 'sawtooth', start: 210, end: 90, duration: 0.24, gain: 0.15 };
const interfaceGroup = 'Интерфейс и покупки';
const doorGroup = 'Двери и шлюз';
const motorFile = 'vacuum/start.wav';
const motorLoopStartSeconds = 1;

const musicTracks = {
  lobby: music('menu-and-lobby.mp3', 'Спокойная игра', 0.24),
  attack: music('action-music-1.mp3', 'Атака', 0.24)
};

const events = {
  uiClick: sample('ui-click.wav', 'Нажатие кнопки', { group: interfaceGroup, gain: 0.8, cooldownSeconds: 0.035 }),
  purchase: sample('purchase.mp3', 'Покупка', { group: interfaceGroup, gain: 0.18 }),
  planetJump: sample('planet-jump.mp3', 'Перелёт между планетами', { group: 'Навигация', gain: 0.65, fromSeconds: 0.12 }),
  turretKitLand: sample('turret-kit-land.mp3', 'Падение коробки с турелью', { group: 'Строительство', gain: 0.6 }),
  turretInstall: sample('turret-install.mp3', 'Установка турели', { group: 'Строительство', gain: 0.3, fromSeconds: 0.09 }),
  ammoCrateLand: sample('ammo-crate-land.mp3', 'Падение ящика с патронами', { group: 'Снабжение', gain: 0.6 }),
  coin: tone('Подбор денег', { group: interfaceGroup, start: 740, end: 1100, duration: 0.13, gain: 0.16, wave: 'sine', cooldownSeconds: 0.08 }),
  drink: sample('drink.mp3', 'Лимонад', { group: interfaceGroup, gain: 1 }),
  hurt: sample('player-hurt.mp3', 'Получение урона', { group: 'Игрок', gain: 0.4, cooldownSeconds: 0.16 }),
  heldItemPickup: sample('held-item-pickup.wav', 'Подбор предмета', { group: 'Игрок', gain: 0.55 }),
  heldItemDrop: sample('held-item-drop.mp3', 'Падение предмета из рук', { group: 'Игрок', gain: 0.6, fromSeconds: 0.648 }),
  lose: tone('Поражение', { group: 'Игрок', start: 310, end: 60, duration: 0.65, gain: 0.2, wave: 'triangle', cooldownSeconds: 0.5 }),
  weaponSwitch: sample('weapon-switch.wav', 'Смена оружия', { group: 'Игрок', gain: 0.21, cooldownSeconds: 0.08 }),
  vacuum: sample('vacuum/pickup.wav', 'Сбор мусора', { group: 'Пылесос', gain: 0.52, cooldownSeconds: 0.105, rates: [1, 1.12, 0.92, 1.05, 0.97] }),
  doorOpen: sample('test/cozy/open-1.wav', 'Открытие двери', { group: doorGroup, gain: 0.31, cooldownSeconds: 0.1, fallback: doorTone }),
  doorClose: sample('test/cozy/open-3.wav', 'Закрытие двери', { group: doorGroup, gain: 0.31, cooldownSeconds: 0.1, fallback: doorTone }),
  zombieDoorHit: sample([
    'doors/zombie-hit-1.wav', 'doors/zombie-hit-2.wav', 'doors/zombie-hit-3.wav', 'doors/zombie-hit-4.wav',
    'doors/zombie-hit-5.wav', 'doors/zombie-hit-6.wav', 'doors/zombie-hit-7.wav'
  ], 'Удар зомби по двери', { group: doorGroup, gain: 0.46, cooldownSeconds: 0.045 }),
  door: tone('Сброс мусора', { group: doorGroup, ...doorTone, cooldownSeconds: 0.1 }),
  shot: sample('spray-shot.wav', 'Спрей', { group: 'Стрельба', gain: 0.33, cooldownSeconds: 0.055 }),
  turret: tone('Турель', { group: 'Стрельба', start: 540, end: 130, duration: 0.09, gain: 0.11, wave: 'square', cooldownSeconds: 0.065 }),
  impact: tone('Попадание снаряда', { group: 'Стрельба', start: 110, end: 55, duration: 0.12, gain: 0.16, wave: 'triangle', cooldownSeconds: 0.045 }),
  hammerSwing: sample('hammer/swing.wav', 'Взмах', { group: 'Молоток', gain: 0.72 }),
  hammerHit: sample([
    'hammer/hit-cartoon.wav', 'hammer/hit-wood.wav', 'hammer/hit-boing.wav'
  ], 'Удар по предмету', { group: 'Молоток', gain: 0.62 }),
  hammerZombieHit: sample('hammer/zombie-hit.mp3', 'Удар по зомби', { group: 'Молоток', gain: 0.45 }),
  repair: sample('repair.wav', 'Ремонт и установка', { group: 'Молоток', gain: 0.45 }),
  zombieVoice: sample('zombie-voice.mp3', 'Обычный зомби', { group: 'Голоса зомби', gain: 0.55 }),
  flyZombieVoice: sample('fly-zombie-voice.mp3', 'Летающий зомби', { group: 'Голоса зомби', gain: 0.45 }),
  pumpkinHarvest: sample('pumpkin-harvest.mp3', 'Сбор с куста', { group: 'Тыква', gain: 0.8 }),
  pumpkinThrow: sample('pumpkin-throw.mp3', 'Бросок', { group: 'Тыква', gain: 0.61 }),
  pumpkinFuse: sample('pumpkin-fuse.wav', 'Запал', { group: 'Тыква', gain: 0.66 }),
  pumpkinExplosion: sample('pumpkin-explosion.wav', 'Взрыв', { group: 'Тыква', gain: 0.8, rangeMeters: 46 }),
  arcadeShotLeft: sample('arcade/shot-1.wav', 'Левый ствол', { group: 'Игровая', gain: 0.24 }),
  arcadeShotRight: sample('arcade/shot-2.wav', 'Правый ствол', { group: 'Игровая', gain: 0.24 }),
  arcadeTurretTurn: sample('arcade/turret-turn.mp3', 'Поворот аркадной турели', { group: 'Игровая', gain: 0.34, fromSeconds: 0.035, interruptGroup: 'arcade-servo' }),
  arcadeDrop: sample('arcade/arcade-drop.mp3', 'Захват игрушки', { group: 'Игровая', gain: 0.38 }),
  arcadeWin: sample('arcade/arcade-win.mp3', 'Выигрыш', { group: 'Игровая', gain: 0.44 }),
  arcadeLose: sample('arcade/arcade-lose.mp3', 'Промах', { group: 'Игровая', gain: 0.36 })
};

const movement = {
  footsteps: sample('footsteps.wav', 'Шаги', { group: 'Игрок', gain: 0.25, loop: true }),
  vacuumStart: sample(motorFile, 'Включение', { group: 'Пылесос', gain: 0.5, toSeconds: motorLoopStartSeconds }),
  vacuumHum: sample(motorFile, 'Гул', { group: 'Пылесос', gain: 0.5, fromSeconds: motorLoopStartSeconds, loop: true }),
  vacuumStop: sample('vacuum/stop.wav', 'Выключение', { group: 'Пылесос', gain: 0.78 })
};

const worldLoops = {
  conveyorHum: sample('conveyor-hum.wav', 'Гул конвейера', { group: 'Снабжение', gain: 0.32, rangeMeters: 18, loop: true })
};

// The engine impact at 15.51 s in the recording, followed by 3.3 s of decay.
export const dockingSounds = {
  shuttleDocking: { ...sample('shuttle-docking.mp3', 'Грузовой челнок', { group: 'Стыковка', gain: 0.68, rangeMeters: 145 }), contactSeconds: 7.4 },
  enemyShipDocking: { ...sample('boarding-docking.mp3', 'Корабль врагов', { group: 'Стыковка', gain: 0.8, rangeMeters: 240 }), contactSeconds: 12 }
};

export const effects = { ...events, ...movement, ...worldLoops, ...dockingSounds };
export const tracks = { ...musicTracks, ...effects };
export type GameSound = keyof typeof events;
export type EffectChannel = keyof typeof effects;
export type MusicChannel = keyof typeof musicTracks;
export type MixChannel = keyof typeof tracks;
export function isMusicChannel(id: MixChannel): id is MusicChannel { return tracks[id].kind === 'music'; }
export type SoundPosition = Readonly<{ x: number; y: number; z: number }>;
export type PlaySound = (id: GameSound, position?: SoundPosition) => void;
export type CreateWorldLoop = (id: keyof typeof worldLoops, position: SoundPosition) => (active: boolean) => void;
export type SyncDockingSound = (id: keyof typeof dockingSounds, position: SoundPosition, secondsToDock: number | undefined) => void;

export const audioConfig = {
  legacyVolumeKey: 'kubotseh-volume',
  soundVolumeKey: 'kubotseh-sound-volume',
  musicVolumeKey: 'kubotseh-music-volume',
  defaultVolume: 0.55,
  spatial: {
    nearMeters: 2.5, rangeMeters: 30, rearGain: 0.78, maxPan: 0.9,
    smoothingSeconds: 0.02, priorityRatio: 1.6
  },
  music: { menuMultiplier: 0.7, fadeSeconds: 0.35, switchFadeSeconds: 0.16 },
  footstepsFadeSeconds: 0.05,
  worldLoopFadeSeconds: 0.12,
  dockingResyncSeconds: 0.08,
  dockingFadeSeconds: 0.035,
  vacuumFadeSeconds: 0.06
} as const;
