import { audioConfig, type GameSound } from './config';

type PlayingClip = { source: AudioBufferSourceNode; gain: GainNode };

export class GameAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private music?: { track: HTMLAudioElement; gain: GainNode };
  private musicMode: keyof typeof audioConfig.music.tracks = 'lobby';
  private musicSwitch?: number;
  private musicDucked = true;
  private readonly clips = new Map<string,AudioBuffer>();
  private readonly loading = new AbortController();
  private readonly lastPlayed = new Map<GameSound,number>();
  private footsteps?: PlayingClip;
  private vacuumSound?: { startup: AudioBuffer; hum: AudioBuffer };
  private vacuumMotor?: { startup: PlayingClip; hum: PlayingClip };
  private vacuumTail?: PlayingClip;
  private pickupIndex = 0;
  private level = this.readVolume();

  get volume(): number { return this.level; }

  setVolume(value: number): void {
    this.level=Math.max(0,Math.min(1,value));
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.level,this.context.currentTime,0.015);
    try { localStorage.setItem(audioConfig.storageKey,String(this.level)); } catch { /* Storage may be disabled. */ }
  }

  unlock(): void {
    if (typeof AudioContext==='undefined') return;
    if (!this.context) {
      try {
        this.context=new AudioContext();
        this.master=this.context.createGain();
        this.master.gain.value=this.level;
        this.master.connect(this.context.destination);
        void this.loadClip(this.context,audioConfig.footsteps.sample);
        void this.loadClip(this.context,audioConfig.vacuum.start);
        void this.loadClip(this.context,audioConfig.vacuum.stop);
        for (const preset of Object.values(audioConfig.sounds)) {
          if ('sample' in preset) void this.loadClip(this.context,preset.sample);
        }
      } catch {
        this.context=undefined;
        this.master=undefined;
        return;
      }
    }
    if (this.context.state==='suspended') void this.context.resume().catch(()=>{});
    if (!this.music && this.master && typeof Audio!=='undefined') {
      // Stream the full track instead of decoding it into a long in-memory effects buffer.
      const track=new Audio(import.meta.env.BASE_URL+audioConfig.music.tracks[this.musicMode]);
      track.loop=true;
      const gain=this.context.createGain();
      gain.gain.value=this.musicGain;
      this.context.createMediaElementSource(track).connect(gain).connect(this.master);
      this.music={track,gain};
      document.addEventListener('visibilitychange',()=>{
        if (document.hidden) track.pause();
        else this.resumeMusic();
      },{signal:this.loading.signal});
    }
    this.resumeMusic();
  }

  private resumeMusic(): void {
    const track=this.music?.track;
    if (track?.paused && !track.error && !document.hidden) {
      void track.play().catch(()=>{ /* Retry on the next user gesture if autoplay was blocked. */ });
    }
  }

  private get musicGain(): number {
    const {gain,menuMultiplier}=audioConfig.music;
    return this.musicDucked ? gain*menuMultiplier : gain;
  }

  setMusicMode(mode: keyof typeof audioConfig.music.tracks): void {
    if (this.musicMode===mode) return;
    this.musicMode=mode;
    const {music,context}=this;
    if (!music || !context) return;
    const {switchFadeSeconds,tracks}=audioConfig.music;
    const volume=music.gain.gain;
    // A quick reversal during fade-out can keep playing the original track.
    if (this.musicSwitch!==undefined) {
      window.clearTimeout(this.musicSwitch);
      this.musicSwitch=undefined;
      volume.setTargetAtTime(this.musicGain,context.currentTime,switchFadeSeconds/5);
      return;
    }
    volume.setTargetAtTime(0,context.currentTime,switchFadeSeconds/5);
    this.musicSwitch=window.setTimeout(()=>{
      this.musicSwitch=undefined;
      music.track.pause();
      music.track.src=import.meta.env.BASE_URL+tracks[mode];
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

  private async loadClip(context: AudioContext,path:string): Promise<void> {
    try {
      const response=await fetch(import.meta.env.BASE_URL+path,{signal:this.loading.signal});
      if (!response.ok) return;
      const clip=await context.decodeAudioData(await response.arrayBuffer());
      if (this.loading.signal.aborted) return;
      if (path===audioConfig.vacuum.start) {
        // Keep the spin-up out of the looping source, even on browsers that loop the entire buffer.
        const split=Math.round(audioConfig.vacuum.loopStartSeconds*clip.sampleRate);
        const slice=(from:number,to:number)=>{
          const part=context.createBuffer(clip.numberOfChannels,to-from,clip.sampleRate);
          for (let i=0;i<clip.numberOfChannels;i++)
            part.copyToChannel(clip.getChannelData(i).subarray(from,to),i);
          return part;
        };
        this.vacuumSound={startup:slice(0,split),hum:slice(split,clip.length)};
      } else this.clips.set(path,clip);
    } catch { /* Missing clips should not interrupt gameplay. */ }
  }

  private startClip(context: AudioContext, master: GainNode, clip: AudioBuffer, volume: number,
    options: { loop?: boolean; rate?: number; when?: number } = {}): PlayingClip {
    const source=context.createBufferSource();
    const gain=context.createGain();
    source.buffer=clip;
    source.loop=options.loop ?? false;
    source.playbackRate.value=options.rate ?? 1;
    gain.gain.value=volume;
    source.connect(gain).connect(master);
    source.onended=()=>{
      if (this.vacuumTail?.source===source) this.vacuumTail=undefined;
      source.disconnect();
      gain.disconnect();
    };
    source.start(options.when ?? context.currentTime);
    return {source,gain};
  }

  private fadeOut(clip: PlayingClip, seconds: number): void {
    const now=clip.source.context.currentTime;
    clip.gain.gain.setTargetAtTime(0,now,seconds/5);
    clip.source.stop(now+seconds);
  }

  setFootsteps(moving: boolean): void {
    const {context,master}=this;
    if (!context || !master) return;
    const {sample,gain,fadeOutSeconds}=audioConfig.footsteps;
    if (moving && this.level>0) {
      if (this.footsteps) return;
      const clip=this.clips.get(sample);
      if (clip) this.footsteps=this.startClip(context,master,clip,gain,{loop:true});
    } else if (this.footsteps) {
      this.fadeOut(this.footsteps,fadeOutSeconds);
      this.footsteps=undefined;
    }
  }

  setVacuumActive(active: boolean, silent=false): void {
    const {context,master}=this;
    if (!context || !master) return;
    const config=audioConfig.vacuum;
    if (this.vacuumTail && (active || silent || !this.level)) {
      this.fadeOut(this.vacuumTail,config.fadeOutSeconds);
      this.vacuumTail=undefined;
    }
    if (active && this.level>0) {
      if (this.vacuumMotor || !this.vacuumSound) return;
      const {startup,hum}=this.vacuumSound;
      const when=context.currentTime;
      this.vacuumMotor={
        startup:this.startClip(context,master,startup,config.gain,{when}),
        hum:this.startClip(context,master,hum,config.gain,{loop:true,when:when+startup.duration})
      };
    } else if (this.vacuumMotor) {
      this.fadeOut(this.vacuumMotor.startup,config.fadeOutSeconds);
      this.fadeOut(this.vacuumMotor.hum,config.fadeOutSeconds);
      this.vacuumMotor=undefined;
      const clip=this.clips.get(config.stop);
      if (!silent && this.level>0 && clip) this.vacuumTail=this.startClip(context,master,clip,config.stopGain);
    }
  }

  play(sound: GameSound): void {
    if (this.level===0) return;
    this.unlock();
    const context=this.context, master=this.master;
    if (!context || !master) return;
    const soundConfig=audioConfig.sounds[sound];
    const now=context.currentTime;
    if (now-(this.lastPlayed.get(sound) ?? -Infinity)<soundConfig.cooldown) return;
    this.lastPlayed.set(sound,now);
    const clip='sample' in soundConfig && this.clips.get(soundConfig.sample);
    if (clip) {
      const rate='rates' in soundConfig ? soundConfig.rates[this.pickupIndex++ % soundConfig.rates.length] : 1;
      this.startClip(context,master,clip,soundConfig.gain,{rate});
      return;
    }
    if (sound==='vacuum') return;
    const preset='sample' in soundConfig ? audioConfig.sounds.door : soundConfig;
    const oscillator=context.createOscillator();
    const envelope=context.createGain();
    oscillator.type=preset.wave;
    oscillator.frequency.setValueAtTime(preset.start,now);
    oscillator.frequency.exponentialRampToValueAtTime(preset.end,now+preset.duration);
    envelope.gain.setValueAtTime(0.001,now);
    envelope.gain.linearRampToValueAtTime(preset.gain,now+0.008);
    envelope.gain.exponentialRampToValueAtTime(0.001,now+preset.duration);
    oscillator.connect(envelope).connect(master);
    oscillator.start(now);
    oscillator.stop(now+preset.duration+0.01);
    oscillator.onended=()=>{ oscillator.disconnect(); envelope.disconnect(); };
  }

  dispose(): void {
    this.setFootsteps(false);
    this.setVacuumActive(false,true);
    if (this.musicSwitch!==undefined) window.clearTimeout(this.musicSwitch);
    this.loading.abort();
    if (this.music) {
      this.music.track.pause();
      this.music.track.removeAttribute('src');
      this.music.track.load();
      this.music=undefined;
    }
    this.clips.clear();
    this.vacuumSound=undefined;
    if (this.context) void this.context.close();
  }

  private readVolume(): number {
    try {
      const stored=localStorage.getItem(audioConfig.storageKey);
      if (stored!==null) {
        const value=Number(stored);
        if (Number.isFinite(value)) return Math.max(0,Math.min(1,value));
      }
    } catch { /* Storage may be disabled. */ }
    return audioConfig.defaultVolume;
  }
}
