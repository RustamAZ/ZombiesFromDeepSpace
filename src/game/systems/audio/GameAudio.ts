import { audioConfig, dockingSounds, tracks, isMusicChannel, type CreateWorldLoop, type GameSound, type MixChannel, type MusicChannel, type SoundPosition, type SyncDockingSound } from './config';
import { MusicStream } from './audioFiles';
import { EffectPlayer, type PlayingEffect } from './EffectPlayer';
import { SpatialAudio } from './SpatialAudio';
import { DevAudioMix } from './DevAudioMix';

export class GameAudio {
  readonly spatial = new SpatialAudio();
  readonly mix = import.meta.env.DEV ? new DevAudioMix() : undefined;
  private context?: AudioContext;
  private effectsOutput?: GainNode;
  private effects?: EffectPlayer;
  private music?: MusicStream;
  private musicMode: MusicChannel = 'lobby';
  private musicSwitch?: number;
  private musicDucked = true;
  private readonly loading = new AbortController();
  private footsteps?: PlayingEffect;
  private readonly activeWorldLoops = new Set<(active: boolean) => void>();
  private readonly approaches = new Map<keyof typeof dockingSounds, { clip: PlayingEffect; contactTime: number }>();
  private worldLoopsPaused = false;
  private vacuumMotor?: { startup: PlayingEffect; hum: PlayingEffect };
  private vacuumTail?: PlayingEffect;
  private soundLevel = this.readVolume(audioConfig.soundVolumeKey);
  private musicLevel = this.readVolume(audioConfig.musicVolumeKey);

  get soundVolume(): number { return this.soundLevel; }
  get musicVolume(): number { return this.musicLevel; }

  setSoundVolume(value: number): void {
    this.soundLevel=this.saveVolume(audioConfig.soundVolumeKey,value);
    if (this.effectsOutput && this.context) this.effectsOutput.gain.setTargetAtTime(this.soundLevel,this.context.currentTime,0.015);
  }

  setMusicVolume(value: number): void {
    this.musicLevel=this.saveVolume(audioConfig.musicVolumeKey,value);
    if (this.music && this.context && this.musicSwitch===undefined)
      this.music.gain.gain.setTargetAtTime(this.musicGain,this.context.currentTime,0.015);
  }

  private suspended = false;
  setSuspended(value: boolean) {
    if (this.suspended === value) return;
    this.suspended = value;
    if (value) {
      this.music?.track.pause();
      void this.context?.suspend().catch(() => {});
    } else if (this.context) {
      void this.context.resume().catch(() => {});
      this.resumeMusic();
    }
  }

  unlock(): void {
    if (this.suspended || this.loading.signal.aborted) return;
    if (typeof AudioContext==='undefined') return;
    if (!this.context) {
      try {
        this.context=new AudioContext();
        this.effectsOutput=this.context.createGain();
        this.effectsOutput.gain.value=this.soundLevel;
        this.effectsOutput.connect(this.context.destination);
        this.effects = new EffectPlayer(this.context, this.effectsOutput, this.spatial, this.mix);
      } catch {
        this.context=undefined;
        this.effectsOutput=undefined;
        return;
      }
    }
    if (this.context.state==='suspended') void this.context.resume().catch(()=>{});
    if (!this.music && typeof Audio!=='undefined') {
      this.music = new MusicStream(this.context, this.musicMode, this.musicGain);
      const { track } = this.music;
      document.addEventListener('visibilitychange',()=>{
        if (document.hidden) track.pause();
        else this.resumeMusic();
      },{signal:this.loading.signal});
    }
    this.resumeMusic();
  }

  private resumeMusic(): void {
    if (this.suspended) return;
    const track=this.music?.track;
    if (track?.paused && !track.error && !document.hidden) {
      void track.play().catch(()=>{ /* Retry on the next user gesture if autoplay was blocked. */ });
    }
  }

  private get musicGain(): number {
    if (this.mix?.open) return 0;
    const {menuMultiplier}=audioConfig.music;
    const {gain}=tracks[this.musicMode];
    return this.musicLevel*(this.mix?.level(this.musicMode) ?? gain)*(this.musicDucked ? menuMultiplier : 1);
  }

  setMusicMode(mode: MusicChannel): void {
    if (this.musicMode===mode) return;
    this.musicMode=mode;
    const {music,context}=this;
    if (!music || !context) return;
    const {switchFadeSeconds}=audioConfig.music;
    const volume=music.gain.gain;
    // A quick reversal during fade-out can keep playing the original track.
    if (this.musicSwitch!==undefined) {
      window.clearTimeout(this.musicSwitch);
      this.musicSwitch=undefined;
      if (music.id === mode) {
        volume.setTargetAtTime(this.musicGain,context.currentTime,switchFadeSeconds/5);
        return;
      }
    }
    volume.setTargetAtTime(0,context.currentTime,switchFadeSeconds/5);
    this.musicSwitch=window.setTimeout(()=>{
      this.musicSwitch=undefined;
      music.select(mode);
      volume.setTargetAtTime(this.musicGain,context.currentTime,switchFadeSeconds/5);
      this.resumeMusic();
    },switchFadeSeconds*1000);
  }

  setMusicDucked(ducked: boolean): void {
    if (this.musicDucked===ducked) return;
    this.musicDucked=ducked;
    if (this.music && this.context && this.musicSwitch===undefined)
      this.music.gain.gain.setTargetAtTime(this.musicGain,this.context.currentTime,audioConfig.music.fadeSeconds/5);
  }

  private fadeIn(clip: PlayingEffect, seconds: number): void {
    const volume = clip.gain.gain;
    const level = volume.value;
    const now = clip.source.context.currentTime;
    volume.setValueAtTime(0, now);
    volume.setTargetAtTime(level, now, seconds / 5);
  }

  private fadeOut(clip: PlayingEffect, seconds: number): void {
    const now = clip.source.context.currentTime;
    clip.gain.gain.setTargetAtTime(0, now, seconds / 5);
    clip.source.stop(now + seconds);
  }

  readonly createWorldLoop: CreateWorldLoop = (id, position) => {
    let clip: PlayingEffect | undefined;
    const setActive = (active: boolean) => {
      if (active && !this.worldLoopsPaused && !this.suspended && this.soundLevel > 0) {
        if (clip) return;
        clip = this.effects?.play(id, { position });
        if (!clip) return;
        this.fadeIn(clip, audioConfig.worldLoopFadeSeconds);
        this.activeWorldLoops.add(setActive);
      } else if (clip) {
        this.fadeOut(clip, audioConfig.worldLoopFadeSeconds);
        this.activeWorldLoops.delete(setActive);
        clip = undefined;
      }
    };
    return setActive;
  };

  // Follow simulation time even when an approach is shortened, paused or slowed by a long frame.
  readonly syncDockingSound: SyncDockingSound = (id, position, secondsToDock) => {
    const current = this.approaches.get(id);
    if (secondsToDock === undefined && !current) return;
    const now = this.context?.currentTime;
    if (now === undefined || this.worldLoopsPaused || this.suspended) return;
    const fade = audioConfig.dockingFadeSeconds;
    if (current) {
      if (secondsToDock !== undefined && Math.abs(current.contactTime - now - secondsToDock) < audioConfig.dockingResyncSeconds) {
        if (secondsToDock === 0) this.approaches.delete(id); // Let the engine wind down naturally.
        return;
      }
      this.fadeOut(current.clip, fade);
      this.approaches.delete(id);
    }
    if (secondsToDock === undefined || !this.soundLevel) return;
    const offsetSeconds = dockingSounds[id].contactSeconds - secondsToDock;
    if (offsetSeconds < 0) return;
    const clip = this.effects?.play(id, { position, when: now, offsetSeconds });
    if (!clip) return;
    if (offsetSeconds > fade) this.fadeIn(clip, fade);
    if (secondsToDock > 0) this.approaches.set(id, { clip, contactTime: now + secondsToDock });
  };

  setWorldLoopsPaused(paused: boolean): void {
    this.worldLoopsPaused = paused;
    if (!paused) return;
    for (const setActive of this.activeWorldLoops) setActive(false);
    for (const { clip } of this.approaches.values()) this.fadeOut(clip, audioConfig.dockingFadeSeconds);
    this.approaches.clear();
  }

  setFootsteps(moving: boolean): void {
    if (moving && this.soundLevel > 0) {
      this.footsteps ??= this.effects?.play('footsteps');
    } else if (this.footsteps) {
      this.fadeOut(this.footsteps, audioConfig.footstepsFadeSeconds);
      this.footsteps = undefined;
    }
  }

  setVacuumActive(active: boolean, silent = false): void {
    const { effects, context } = this;
    if (!effects || !context) return;
    const fade = audioConfig.vacuumFadeSeconds;
    if (this.vacuumTail && (active || silent || !this.soundLevel)) {
      this.fadeOut(this.vacuumTail, fade);
      this.vacuumTail = undefined;
    }
    if (active && this.soundLevel > 0) {
      if (this.vacuumMotor) return;
      const intro = effects.buffer('vacuumStart');
      if (!intro || !effects.buffer('vacuumHum')) return;
      const when = context.currentTime;
      const startup = effects.play('vacuumStart', { when });
      if (!startup) return;
      const hum = effects.play('vacuumHum', { when: when + intro.duration });
      if (hum) this.vacuumMotor = { startup, hum };
      else startup.source.stop();
    } else if (this.vacuumMotor) {
      this.fadeOut(this.vacuumMotor.startup, fade);
      this.fadeOut(this.vacuumMotor.hum, fade);
      this.vacuumMotor = undefined;
      if (!silent && this.soundLevel > 0) {
        const tail = this.vacuumTail = effects.play('vacuumStop');
        tail?.source.addEventListener('ended', () => {
          if (this.vacuumTail === tail) this.vacuumTail = undefined;
        }, { once: true });
      }
    }
  }

  async playUiClick(): Promise<void> {
    if (this.mix?.open || this.suspended || this.soundLevel === 0 || this.loading.signal.aborted) return;
    this.unlock();
    // The first button press can also be the gesture that starts audio loading.
    if (!this.effects?.buffer('uiClick')) await this.effects?.ready('uiClick');
    if (!this.mix?.open && !this.suspended && this.soundLevel > 0 && !this.loading.signal.aborted)
      this.effects?.play('uiClick');
  }

  play(sound: GameSound, position?: SoundPosition, delaySeconds = 0): void {
    if (this.soundLevel === 0 || this.suspended) return;
    this.unlock();
    if (this.context) this.effects?.play(sound, { when: this.context.currentTime + delaySeconds, position });
  }

  setMixerOpen(open: boolean): void {
    if (!import.meta.env.DEV || !this.mix) return;
    this.mix.open = open;
    this.mix.stop();
    if (this.music && this.context && this.musicSwitch === undefined)
      this.music.gain.gain.setTargetAtTime(this.musicGain,this.context.currentTime,.015);
  }

  async previewChannel(id: MixChannel, signal: AbortSignal, ended: () => void): Promise<void> {
    if (!import.meta.env.DEV || !this.mix?.open || signal.aborted) return;
    this.unlock();
    const { context, effects, mix } = this;
    if (!context || !effects) throw new Error('Audio unavailable');
    if (isMusicChannel(id)) return mix.listenMusic(id, context, this.musicLevel);
    await effects.ready(id);
    if (signal.aborted || this.loading.signal.aborted) return;
    const source = effects.play(id, { preview: true })?.source;
    if (!source) throw new Error('Missing audio clip');
    mix.listen(source, ended);
  }

  dispose(): void {
    this.setWorldLoopsPaused(true);
    this.spatial.clear();
    this.mix?.dispose();
    this.setFootsteps(false);
    this.setVacuumActive(false,true);
    if (this.musicSwitch!==undefined) window.clearTimeout(this.musicSwitch);
    this.loading.abort();
    this.music?.dispose();
    this.music = undefined;
    this.effects?.dispose();
    this.effects = undefined;
    if (this.context) void this.context.close();
  }

  private saveVolume(key: string, value: number): number {
    const level=Math.max(0,Math.min(1,value));
    try { localStorage.setItem(key,String(level)); } catch { /* Storage may be disabled. */ }
    return level;
  }

  private readVolume(key: string): number {
    try {
      const stored=localStorage.getItem(key) ?? localStorage.getItem(audioConfig.legacyVolumeKey);
      if (stored!==null) {
        const value=Number(stored);
        if (Number.isFinite(value)) return Math.max(0,Math.min(1,value));
      }
    } catch { /* Storage may be disabled. */ }
    return audioConfig.defaultVolume;
  }
}
