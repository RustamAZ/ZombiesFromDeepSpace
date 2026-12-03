import type {
  InteractionHandPoseValues, InteractionHandView
} from '../entities/player/interactionHand/InteractionHandView';

type Axis = 'x' | 'y' | 'z';
type Kind = 'rotation' | 'position';
type Pose = { rotation: InteractionHandPoseValues; position: InteractionHandPoseValues; scale: number };
const axes: readonly Axis[] = ['z', 'y', 'x'];
const scaleMin = 0.5;
const scaleMax = 5;
const defaultStorageKey = 'kubotseh-interaction-hand-pose-v4';
const legacyDefaultStorageKeys = [
  'kubotseh-interaction-hand-pose-v1',
  'kubotseh-interaction-hand-pose-v2',
  'kubotseh-interaction-hand-pose-v3'
] as const;
interface HandTunerOptions {
  readonly storageKey: string;
  readonly shortcut: string;
  readonly label: string;
  readonly className: string;
  readonly showScale?: boolean;
}

export class InteractionHandPoseTuner {
  private readonly opener = document.createElement('button');
  private readonly root = document.createElement('section');
  private readonly status = document.createElement('small');
  private readonly controls = new Map<string, { range: HTMLInputElement; number: HTMLInputElement }>();
  private readonly defaults: Pose;
  private readonly storageKey: string;
  private readonly showScale: boolean;
  private values: Pose;

  constructor(private readonly view: InteractionHandView, onOpen: () => void, onClose: () => void,
    options: HandTunerOptions = {storageKey:defaultStorageKey,shortcut:'F1',
      label:'Рука',className:'hand-pose',showScale:true}) {
    this.storageKey = options.storageKey;
    this.showScale = options.showScale ?? false;
    this.defaults = { rotation: view.poseAnglesDegrees, position: view.posePositionMeters,
      scale: view.poseScale };
    this.values = { rotation: { ...this.defaults.rotation }, position: { ...this.defaults.position },
      scale: this.defaults.scale };
    if (this.storageKey === defaultStorageKey) {
      try {
        for (const key of legacyDefaultStorageKeys) localStorage.removeItem(key);
      } catch { /* Storage is optional. */ }
    }
    this.restore();

    this.opener.type = 'button';
    this.opener.className = `vacuum-pose-opener ${options.className}-opener`;
    this.opener.textContent = `${options.label} · ${options.shortcut}`;
    this.opener.addEventListener('click', onOpen);

    this.root.className = `vacuum-pose-tuner ${options.className}-tuner`;
    this.root.hidden = true;
    const title = document.createElement('strong');
    title.textContent = `Положение: ${options.label.toLowerCase()} при нажатии`;
    this.root.append(title);
    this.heading('Поворот относительно камеры · градусы');
    for (const axis of axes) this.axis('rotation', axis);
    this.heading('Положение относительно камеры · метры');
    for (const axis of axes) this.axis('position', axis);
    if (this.showScale) {
      this.heading('Размер руки');
      this.scaleControl();
    }

    const actions = document.createElement('div');
    actions.className = 'vacuum-pose-tuner__actions';
    actions.append(
      this.button('Сбросить', () => this.reset()),
      this.button('Копировать', () => { void this.copy(); }),
      this.button('Вернуться в игру', onClose)
    );
    this.root.append(actions, this.status);
    document.querySelector('#workshop')!.append(this.opener, this.root);
    this.sync();
  }

  get isOpen(): boolean { return !this.root.hidden; }

  show(): void {
    this.root.hidden = false;
    this.opener.hidden = true;
    this.controls.get('rotation-z')?.range.focus();
  }

  hide(): void {
    this.root.hidden = true;
    this.opener.hidden = false;
  }

  dispose(): void { this.root.remove(); this.opener.remove(); }

  private heading(label: string): void {
    const heading = document.createElement('small');
    heading.className = 'vacuum-pose-tuner__heading';
    heading.textContent = label;
    this.root.append(heading);
  }

  private axis(kind: Kind, axis: Axis): void {
    const row = document.createElement('label');
    row.className = 'vacuum-pose-tuner__axis';
    const name = document.createElement('span');
    name.textContent = axis.toUpperCase();
    const range = document.createElement('input');
    const number = document.createElement('input');
    range.type = 'range';
    number.type = 'number';
    const min = kind === 'rotation' ? -180 : axis === 'z' ? 0.1 : -2;
    const max = kind === 'rotation' ? 180 : axis === 'z' ? 4 : 2;
    const step = kind === 'rotation' ? 0.5 : 0.01;
    for (const input of [range, number]) {
      input.min = String(min); input.max = String(max); input.step = String(step);
      input.setAttribute('aria-label', `${kind === 'rotation' ? 'Поворот' : 'Положение'} ${axis.toUpperCase()}`);
    }
    range.addEventListener('input', () => this.setAxis(kind, axis, Number(range.value)));
    number.addEventListener('input', () => {
      if (number.value !== '') this.setAxis(kind, axis, Number(number.value));
    });
    number.addEventListener('change', () => {
      number.value = this.format(this.values[kind][axis], kind);
    });
    row.append(name, range, number);
    this.controls.set(`${kind}-${axis}`, { range, number });
    this.root.append(row);
  }

  private scaleControl(): void {
    const row = document.createElement('label');
    row.className = 'vacuum-pose-tuner__axis';
    const name = document.createElement('span');
    name.textContent = '×';
    const range = document.createElement('input');
    const number = document.createElement('input');
    range.type = 'range';
    number.type = 'number';
    for (const input of [range, number]) {
      input.min = String(scaleMin);
      input.max = String(scaleMax);
      input.step = '0.025';
      input.setAttribute('aria-label', 'Масштаб руки');
    }
    range.addEventListener('input', () => this.setScale(Number(range.value)));
    number.addEventListener('input', () => {
      if (number.value !== '') this.setScale(Number(number.value));
    });
    number.addEventListener('change', () => {
      number.value = this.values.scale.toFixed(3);
    });
    row.append(name, range, number);
    this.controls.set('scale', { range, number });
    this.root.append(row);
  }

  private setScale(value: number): void {
    if (!Number.isFinite(value)) return;
    this.values.scale = Math.max(scaleMin, Math.min(scaleMax, value));
    this.view.setPoseScale(this.values.scale);
    this.sync();
    this.persist();
  }

  private setAxis(kind: Kind, axis: Axis, value: number): void {
    if (!Number.isFinite(value)) return;
    const min = kind === 'rotation' ? -180 : axis === 'z' ? 0.1 : -2;
    const max = kind === 'rotation' ? 180 : axis === 'z' ? 4 : 2;
    this.values[kind] = { ...this.values[kind], [axis]: Math.max(min, Math.min(max, value)) };
    if (kind === 'rotation') this.view.setPoseAnglesDegrees(this.values.rotation);
    else this.view.setPosePositionMeters(this.values.position);
    this.sync();
    this.persist();
  }

  private sync(): void {
    for (const kind of ['rotation', 'position'] as const) for (const axis of axes) {
      const control = this.controls.get(`${kind}-${axis}`);
      if (!control) continue;
      const value = this.format(this.values[kind][axis], kind);
      control.range.value = value;
      if (document.activeElement !== control.number) control.number.value = value;
    }
    const scaleControl = this.controls.get('scale');
    if (scaleControl) {
      const value = this.values.scale.toFixed(3);
      scaleControl.range.value = value;
      if (document.activeElement !== scaleControl.number) scaleControl.number.value = value;
    }
    const r = this.values.rotation, p = this.values.position;
    this.status.textContent = `Углы X ${this.format(r.x, 'rotation')}° · Y ${this.format(r.y, 'rotation')}° · Z ${this.format(r.z, 'rotation')}°\n` +
      `Позиция X ${this.format(p.x, 'position')} · Y ${this.format(p.y, 'position')} · Z ${this.format(p.z, 'position')}` +
      (this.showScale ? `\nМасштаб ${this.values.scale.toFixed(3)}` : '');
  }

  private reset(): void {
    this.values = { rotation: { ...this.defaults.rotation }, position: { ...this.defaults.position },
      scale: this.defaults.scale };
    this.view.setPoseAnglesDegrees(this.values.rotation);
    this.view.resetPosePosition();
    this.view.setPoseScale(this.values.scale);
    this.sync();
    try { localStorage.removeItem(this.storageKey); } catch { /* Storage is optional. */ }
  }

  private async copy(): Promise<void> {
    const r = this.values.rotation, p = this.values.position;
    const value = `Рука — углы: X ${this.format(r.x, 'rotation')}°, Y ${this.format(r.y, 'rotation')}°, Z ${this.format(r.z, 'rotation')}°; ` +
      `положение: X ${this.format(p.x, 'position')}, Y ${this.format(p.y, 'position')}, Z ${this.format(p.z, 'position')}` +
      (this.showScale ? `; масштаб: ${this.values.scale.toFixed(3)}` : '');
    try {
      await navigator.clipboard.writeText(value);
      this.status.textContent = 'Углы и положение скопированы';
    } catch { this.status.textContent = value; }
  }

  private restore(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null') as Partial<Pose> | null;
      if (!saved) return;
      for (const kind of ['rotation', 'position'] as const) {
        const values = saved[kind];
        if (!values || !axes.every(axis => Number.isFinite(values[axis]))) continue;
        for (const axis of axes) {
          const min = kind === 'rotation' ? -180 : axis === 'z' ? 0.1 : -2;
          const max = kind === 'rotation' ? 180 : axis === 'z' ? 4 : 2;
          this.values[kind] = { ...this.values[kind], [axis]: Math.max(min, Math.min(max, values[axis])) };
        }
        if (kind === 'rotation') this.view.setPoseAnglesDegrees(this.values.rotation);
        else this.view.setPosePositionMeters(this.values.position);
      }
      if (this.showScale && typeof saved.scale === 'number' && Number.isFinite(saved.scale)) {
        this.values.scale = Math.max(scaleMin, Math.min(scaleMax, saved.scale));
        this.view.setPoseScale(this.values.scale);
      }
    } catch { /* Storage is optional. */ }
  }

  private persist(): void {
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.values)); }
    catch { /* Storage is optional. */ }
  }

  private format(value: number, kind: Kind): string {
    return value.toFixed(kind === 'rotation' ? 1 : 2);
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }
}
