// The gameplay mixer stays independent of the test bank.
export const clips = {
  open:    { count: 2, interval: 1.02, variation: .045 },
  close:   { count: 2, interval: 1.02, variation: .045 },
  step:    { count: 9, interval: .242, variation: .085 },
  vacuum:  { count: 2, interval: 2.85, variation: .043 },
  blaster: { count: 5, interval: .246, variation: .065 },
  turret:  { count: 9, interval: .137, variation: .08 },
  player:  { count: 3, interval: .74, variation: .055 },
  zombie:  { count: 3, interval: .77, variation: .075 },
  death:   { count: 3, interval: 1.57, variation: .065 }
};
export type Clip = keyof typeof clips;
export type SoundBank = 'original' | 'soft' | 'cozy';
export const clipIds = Object.keys(clips) as Clip[];
export const takes = [1,2,3] as const;
export type Take = typeof takes[number];
export interface PreviewEvent {
  id: Clip;
  take: Take;
  start: number;
  duration: number;
  buffer: AudioBuffer;
}

export class SoundPreview {
  private readonly cache = new Map<string,Promise<AudioBuffer>>();
  private readonly last = new Map<Clip,Take>();
  private readonly sources = new Set<AudioBufferSourceNode>();
  private context?: AudioContext;
  private output?: GainNode;
  private bus?: GainNode;
  private request = 0;
  private frame = 0;
  private readonly abort = new AbortController();

  constructor(private volume: number,
    private readonly update: (event?: PreviewEvent,progress?: number)=>void) {}

  setVolume(value: number) {
    this.volume = value;
    if (this.output) this.output.gain.setTargetAtTime(value,this.output.context.currentTime,.01);
  }

  private load(context: AudioContext,bank: SoundBank,id: Clip,take: Take) {
    const folder = bank === 'cozy' && id !== 'open' && id !== 'step' ? 'soft' : bank;
    const key = (folder === 'original' ? '' : folder + '/') + id + '-' + take;
    let data = this.cache.get(key);
    if (!data) {
      data = fetch(import.meta.env.BASE_URL+'assets/audio/test/'+key+'.wav',{signal:this.abort.signal})
        .then(response=>{
          if (!response.ok) throw Error('Missing audio '+key);
          return response.arrayBuffer();
        }).then(bytes=>context.decodeAudioData(bytes))
        .catch(error=>{this.cache.delete(key);throw error;});
      this.cache.set(key,data);
    }
    return data;
  }

  private sequence(id: Clip,count: number) {
    const result: Take[] = [];
    while (result.length<count) {
      const bag = [...takes];
      while (bag.length && result.length<count) {
        const choices = bag.filter(n=>n!==this.last.get(id));
        const n = choices[Math.floor(Math.random()*choices.length)];
        result.push(n);
        bag.splice(bag.indexOf(n),1);
        this.last.set(id,n);
      }
    }
    return result;
  }

  // A numbered take is dry and repeatable. A series uses the audio clock,
  // including when several short tails overlap or rendering slows down.
  async play(bank: SoundBank, id?: Clip, exact?: Take) {
    this.stop();
    const token = this.request;
    try {
      const context = this.context ??= new AudioContext();
      if (!this.output) {
        this.output=context.createGain();
        this.output.gain.value=this.volume;
        this.output.connect(context.destination);
      }
      const resume=context.resume();
      const loop = bank === 'cozy' && id === 'step' && exact !== undefined;
      const groups=(id?[id]:clipIds).map(key=>{
        const count = id ? clips[key].count : Math.max(takes.length, clips[key].count);
        const audition = bank === 'cozy' && (key === 'open' || key === 'step');
        const numbers = exact ? [exact] : audition ? takes : this.sequence(key, count);
        return numbers.map(take=>({id:key,take,audition,data:this.load(context,bank,key,take)}));
      });
      await Promise.all([resume,...groups.flat().map(entry=>entry.data)]);
      if (token!==this.request) return;
      const bus=this.bus=context.createGain();
      bus.connect(this.output);
      const events: PreviewEvent[]=[];
      let start=context.currentTime+.018, end=start;
      for (const group of groups) {
        for (const entry of group) {
          const {id:key,take}=entry, clip=clips[key];
          const buffer=await entry.data;
          const source=context.createBufferSource();
          source.buffer=buffer;
          source.loop=loop;
          const speed=exact || entry.audition ? 1 : 1+(Math.random()*2-1)*clip.variation;
          source.playbackRate.value=speed;
          const duration=buffer.duration/speed;
          events.push({id:key,take,start,duration,buffer});
          source.connect(bus);
          source.onended=()=>{
            this.sources.delete(source);
            source.disconnect();
          };
          source.start(start);
          this.sources.add(source);
          end=Math.max(end,start+duration);
          if (key === 'step' && entry.audition) start=end+.6;
          else start += clip.interval * (key === 'step' ? .97 + Math.random() * .06 : 1);
        }
        start=end+.34;
      }
      let index=0;
      const tick=()=>{
        const now=context.currentTime;
        if (!loop && now>=end) {this.stop();return;}
        while (index+1<events.length && now>=events[index+1].start) index++;
        const event=events[index];
        const progress=Math.max(0,(now-event.start)/event.duration);
        this.update(event,loop ? progress%1 : Math.min(1,progress));
        this.frame=requestAnimationFrame(tick);
      };
      tick();
    } catch (error) {
      if (token===this.request) {this.stop();throw error;}
    }
  }

  stop() {
    this.request++;
    cancelAnimationFrame(this.frame);
    if (this.bus) {
      const bus=this.bus;
      bus.gain.setTargetAtTime(0,bus.context.currentTime,.004);
      for (const source of this.sources) source.stop(bus.context.currentTime+.023);
      this.sources.clear();
      setTimeout(()=>bus.disconnect(),35);
      this.bus=undefined;
    }
    this.update();
  }

  dispose() {
    this.abort.abort();
    this.stop();
    this.cache.clear();
    void this.context?.close();
  }
}
