import type { GameAudio } from '../../systems/audio/GameAudio';
import { tracks, isMusicChannel, type MixChannel } from '../../systems/audio/config';
import './audioMixer.css';

export class AudioMixer {
  private readonly dialog = document.createElement('dialog');
  private readonly mix;
  private readonly status: HTMLElement;
  private readonly rows = new Map<MixChannel, HTMLElement>();
  private readonly repeat: HTMLInputElement;
  private playing?: { id: MixChannel; controller: AbortController };
  private timer?: number;

  constructor(private readonly audio: GameAudio) {
    this.mix = audio.mix!;
    const dialog = this.dialog;
    dialog.className = 'dev-mixer';
    dialog.setAttribute('aria-labelledby', 'dev-mixer-title');
    dialog.innerHTML = `
      <header><h2 id="dev-mixer-title">Микшер <small>DEV</small></h2>
        <label><input type="checkbox"> Повтор</label>
        <button data-close aria-label="Закрыть микшер">✕</button>
      </header>
      <main><div></div><div></div></main>
      <footer><span role="status"></span>
        <button data-reset>Сбросить всё</button>
        <button data-copy>Копировать JSON</button>
      </footer>`;
    this.status = dialog.querySelector('[role=status]')!;
    this.repeat = dialog.querySelector('input')!;
    const columns = dialog.querySelectorAll('main > div');
    const groups = new Map<string, HTMLElement>();
    const ids = Object.keys(tracks) as MixChannel[];
    for (const id of ids) {
      const { group: category, label: title } = tracks[id];
      let group = groups.get(category);
      if (!group) {
        group = document.createElement('section');
        group.dataset.category = category;
        group.innerHTML = '<h3>' + category + '</h3>';
        columns[this.rows.size < ids.length / 2 ? 0 : 1].append(group);
        groups.set(category, group);
      }
      const row = document.createElement('div');
      row.innerHTML = `
        <button data-play aria-label="Послушать — ${title}">▶</button>
        <label for="mix-${id}">${title}</label>
        <input id="mix-${id}" type="range" min="0" max="100" step="1">
        <output for="mix-${id}"></output>
        <button data-restore aria-label="Сбросить — ${title}" title="Вернуть исходную громкость">↺</button>`;
      const slider = row.querySelector('input')!;
      slider.oninput = () => this.set(id, slider.valueAsNumber / 100);
      row.querySelector<HTMLButtonElement>('[data-restore]')!.onclick = () => this.set(id);
      row.querySelector<HTMLButtonElement>('[data-play]')!.onclick = () => this.toggle(id);
      group.append(row);
      this.rows.set(id, row);
      this.sync(id);
    }
    dialog.querySelector<HTMLButtonElement>('[data-reset]')!.onclick = () => {
      if (!window.confirm('Вернуть исходную громкость всех звуков?')) return;
      for (const id of this.rows.keys()) if (this.mix.changed(id)) this.set(id);
    };
    dialog.querySelector<HTMLButtonElement>('[data-copy]')!.onclick = () => void this.copy();
    dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => this.close();
    dialog.oncancel = event => { event.preventDefault(); this.close(); };
    document.body.append(dialog);
  }

  get isOpen() { return this.dialog.open; }

  show() {
    if (this.isOpen) return;
    this.audio.setMixerOpen(true);
    this.status.textContent = `Общие уровни · звук ${Math.round(this.audio.soundVolume * 100)}% · музыка ${Math.round(this.audio.musicVolume * 100)}%`;
    this.dialog.showModal();
  }

  close() {
    if (!this.isOpen) return;
    this.stop();
    this.audio.setMixerOpen(false);
    this.dialog.close();
  }

  dispose() { this.close(); this.dialog.remove(); }

  private sync(id: MixChannel) {
    const row = this.rows.get(id)!;
    const percent = Math.round(this.mix.level(id) * 100);
    row.querySelector('input')!.value = String(percent);
    row.querySelector('output')!.value = percent + '%';
    row.querySelector<HTMLButtonElement>('[data-restore]')!.disabled = !this.mix.changed(id);
    const playing = this.playing?.id === id;
    row.classList.toggle('listening', playing);
    const button = row.querySelector('button')!;
    button.textContent = playing ? '■' : '▶';
    button.setAttribute('aria-label', (playing ? 'Остановить' : 'Послушать') + ' — ' + tracks[id].label);
  }

  private set(id: MixChannel, value?: number) {
    this.status.textContent = this.mix.set(id, value) ? 'Сохранено в браузере' : 'Изменено только до перезагрузки';
    this.sync(id);
  }

  private stop() {
    if (!this.playing) return;
    const {id, controller} = this.playing;
    controller.abort();
    window.clearTimeout(this.timer);
    this.playing = undefined;
    this.mix.stop();
    this.sync(id);
  }

  private toggle(id: MixChannel) {
    const same = this.playing?.id === id;
    this.stop();
    if (same) return;
    const music = isMusicChannel(id);
    if ((music ? this.audio.musicVolume : this.audio.soundVolume) === 0) {
      this.status.textContent = music ? 'Включи музыку в настройках' : 'Включи звук в настройках';
      return;
    }
    const controller = new AbortController();
    this.playing = {id, controller};
    this.sync(id);
    const play = () => {
      void this.audio.previewChannel(id, controller.signal, () => {
        if (this.repeat.checked) this.timer = window.setTimeout(play, 400);
        else this.stop();
      }).catch(() => {
        if (controller.signal.aborted) return;
        this.stop();
        this.status.textContent = 'Не удалось воспроизвести звук';
      });
    };
    play();
  }

  private async copy() {
    const json = JSON.stringify(this.mix.snapshot(), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      this.status.textContent = 'Настройки скопированы';
    } catch {
      const link = document.createElement('a');
      link.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(json);
      link.download = 'audio-mix.json';
      link.click();
      this.status.textContent = 'Настройки выгружены в JSON';
    }
  }
}
