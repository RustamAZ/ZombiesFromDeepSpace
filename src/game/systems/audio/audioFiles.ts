import { tracks, type MusicChannel } from './config';

function audioUrl(file: string) {
  return import.meta.env.BASE_URL + 'assets/audio/' + file;
}

/** Each player owns its requests and shares one decode between users of the same file. */
export class AudioFiles {
  private readonly cache = new Map<string, Promise<AudioBuffer>>();
  private readonly loading = new AbortController();

  load(context: AudioContext, file: string): Promise<AudioBuffer> {
    const cached = this.cache.get(file);
    if (cached) return cached;
    const pending = fetch(audioUrl(file), { signal: this.loading.signal })
      .then(response => {
        if (!response.ok) throw new Error('Missing audio: ' + file);
        return response.arrayBuffer();
      })
      .then(bytes => context.decodeAudioData(bytes))
      .catch(error => { this.cache.delete(file); throw error; });
    this.cache.set(file, pending);
    return pending;
  }

  dispose() {
    this.loading.abort();
    this.cache.clear();
  }
}

export function connectSample(context: AudioContext, buffer: AudioBuffer, output: AudioNode, loop = false, rate = 1) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  source.playbackRate.value = rate;
  source.connect(output);
  source.addEventListener('ended', () => source.disconnect(), { once: true });
  return source;
}

/** Long music tracks stream from a media element, including during mixer auditions. */
export class MusicStream {
  readonly track: HTMLAudioElement;
  readonly gain: GainNode;
  private readonly source: MediaElementAudioSourceNode;

  constructor(context: AudioContext, public id: MusicChannel, level: number) {
    this.track = new Audio(audioUrl(tracks[id].file));
    this.track.loop = true;
    this.gain = context.createGain();
    this.gain.gain.value = level;
    this.source = context.createMediaElementSource(this.track);
    this.source.connect(this.gain).connect(context.destination);
  }

  select(id: MusicChannel) {
    this.id = id;
    this.track.pause();
    this.track.src = audioUrl(tracks[id].file);
  }

  dispose() {
    this.track.pause();
    this.track.removeAttribute('src');
    this.track.load();
    this.source.disconnect();
    this.gain.disconnect();
  }
}
