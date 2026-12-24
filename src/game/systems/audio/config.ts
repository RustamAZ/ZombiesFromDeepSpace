export type GameSound = keyof typeof audioConfig.sounds;

export const audioConfig = {
  legacyVolumeKey: 'kubotseh-volume',
  soundVolumeKey: 'kubotseh-sound-volume',
  musicVolumeKey: 'kubotseh-music-volume',
  defaultVolume: 0.55,
  music: {
    tracks: { lobby: 'assets/audio/menu-and-lobby.mp3', attack: 'assets/audio/action-music-1.mp3' },
    gain: 0.24, menuMultiplier: 0.7, fadeSeconds: 0.35, switchFadeSeconds: 0.16
  },
  footsteps: { sample: 'assets/audio/footsteps.wav', gain: 0.25, fadeOutSeconds: 0.05 },
  vacuum: {
    start: 'assets/audio/vacuum/start.wav', stop: 'assets/audio/vacuum/stop.wav',
    loopStartSeconds: 1, gain: 0.5, stopGain: 0.78, fadeOutSeconds: 0.06
  },
  sounds: {
    shot: { start: 720, end: 180, duration: 0.11, gain: 0.2, wave: 'square', cooldown: 0.055 },
    turret: { start: 540, end: 130, duration: 0.09, gain: 0.11, wave: 'square', cooldown: 0.065 },
    impact: { start: 110, end: 55, duration: 0.12, gain: 0.16, wave: 'triangle', cooldown: 0.045 },
    coin: { start: 740, end: 1100, duration: 0.13, gain: 0.16, wave: 'sine', cooldown: 0.08 },
    door: { start: 210, end: 90, duration: 0.24, gain: 0.15, wave: 'sawtooth', cooldown: 0.1 },
    doorOpen: { sample: 'assets/audio/test/cozy/open-1.wav', gain: 0.72, cooldown: 0.1 },
    doorClose: { sample: 'assets/audio/test/cozy/open-3.wav', gain: 0.72, cooldown: 0.1 },
    purchase: { start: 510, end: 810, duration: 0.17, gain: 0.17, wave: 'triangle', cooldown: 0.1 },
    vacuum: { sample: 'assets/audio/vacuum/pickup.wav', gain: 0.52, cooldown: 0.105,
      rates: [1, 1.12, 0.92, 1.05, 0.97] },
    hurt: { start: 160, end: 55, duration: 0.22, gain: 0.22, wave: 'sawtooth', cooldown: 0.16 },
    lose: { start: 310, end: 60, duration: 0.65, gain: 0.2, wave: 'triangle', cooldown: 0.5 }
  }
} as const;
