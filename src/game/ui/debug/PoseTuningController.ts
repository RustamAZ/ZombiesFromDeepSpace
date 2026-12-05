interface Tuner {
  show(): void;
  hide(): void;
  dispose(): void;
}

interface TuningSession {
  playing(): boolean;
  canOpen(): boolean;
  pause(): void;
  resume(): Promise<void>;
  resumeFailed(): void;
}

interface Preset {
  panel: Tuner;
  available?: () => boolean;
  select?: () => void;
  preview?: (enabled: boolean) => void;
}

export class PoseTuningController {
  private readonly presets = new Map<string, Preset>();
  private active?: Preset;
  private revision = 0;

  constructor(private readonly session: TuningSession, signal: AbortSignal) {
    window.addEventListener('keydown', event => {
      const preset = this.presets.get(event.code);
      if (!preset || event.repeat) return;
      event.preventDefault();
      if (this.active === preset) this.close(preset);
      else if (session.playing()) this.open(preset);
    }, { signal });
  }

  get isOpen(): boolean { return !!this.active; }

  register(key: string, create: (open: () => void, close: () => void) => Tuner,
    options: Omit<Preset, 'panel'> = {}): void {
    const panel = create(() => this.open(preset), () => this.close(preset));
    const preset = { panel, ...options };
    this.presets.set(key, preset);
  }

  private open(preset: Preset): void {
    if (this.active || !this.session.canOpen() || preset.available?.() === false) return;
    ++this.revision;
    preset.select?.();
    this.active = preset;
    preset.panel.show();
    preset.preview?.(true);
    this.session.pause();
  }

  private close(preset: Preset): void {
    if (this.active !== preset) return;
    this.hide();
    const revision = this.revision;
    void this.session.resume().catch(() => {
      if (revision !== this.revision) return;
      this.active = preset;
      preset.panel.show();
      preset.preview?.(true);
      this.session.resumeFailed();
    });
  }

  hide(): void {
    ++this.revision;
    this.active?.panel.hide();
    this.active?.preview?.(false);
    this.active = undefined;
  }

  dispose(): void {
    this.hide();
    for (const { panel } of this.presets.values()) panel.dispose();
    this.presets.clear();
  }
}
