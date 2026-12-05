import type { HammerPoseValues, HammerView } from '../entities/weapons/variants/hammer/view/HammerView';

type Axis = 'x' | 'y' | 'z';
type Kind = 'rotation' | 'position' | 'scale';
type Pose = { rotation: HammerPoseValues; position: HammerPoseValues; scale: HammerPoseValues };
const axes: readonly Axis[] = ['z', 'y', 'x'];
const storageKey = 'kubotseh-hammer-pose-v2';
const legacyStorageKey = 'kubotseh-hammer-pose-v1';

export class HammerPoseTuner {
  private readonly opener = document.createElement('button');
  private readonly root = document.createElement('section');
  private readonly status = document.createElement('small');
  private readonly controls = new Map<string, { range: HTMLInputElement; number: HTMLInputElement }>();
  private readonly defaults: Pose;
  private values: Pose;

  constructor(private readonly view: HammerView, onOpen: () => void, onClose: () => void) {
    this.defaults = {
      rotation: view.poseAnglesDegrees,
      position: view.posePositionMeters,
      scale: view.poseScale
    };
    this.values = {
      rotation: { ...this.defaults.rotation },
      position: { ...this.defaults.position },
      scale: { ...this.defaults.scale }
    };
    try { localStorage.removeItem(legacyStorageKey); } catch { /* Storage is optional. */ }
    this.restore();

    this.opener.type = 'button';
    this.opener.className = 'vacuum-pose-opener hammer-pose-opener';
    this.opener.textContent = 'Молоток · F3';
    this.opener.addEventListener('click', onOpen);

    this.root.className = 'vacuum-pose-tuner hammer-pose-tuner';
    this.root.hidden = true;
    const title = document.createElement('strong');
    title.textContent = 'Стартовая поза молотка';
    this.root.append(title);
    this.heading('Поворот относительно камеры · градусы');
    for (const axis of axes) this.axis('rotation', axis);
    this.heading('Позиция относительно камеры · метры');
    for (const axis of axes) this.axis('position', axis);
    this.heading('Размер модели · масштаб по осям');
    for (const axis of axes) this.axis('scale', axis);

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
    const [min, max, step] = this.limits(kind, axis);
    for (const input of [range, number]) {
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      const label = kind === 'rotation' ? 'Поворот' : kind === 'position' ? 'Позиция' : 'Масштаб';
      input.setAttribute('aria-label', `${label} ${axis.toUpperCase()}`);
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

  private setAxis(kind: Kind, axis: Axis, value: number): void {
    if (!Number.isFinite(value)) return;
    const [min, max] = this.limits(kind, axis);
    this.values[kind] = { ...this.values[kind], [axis]: Math.max(min, Math.min(max, value)) };
    this.apply(kind);
    this.sync();
    this.persist();
  }

  private apply(kind: Kind): void {
    if (kind === 'rotation') this.view.setPoseAnglesDegrees(this.values.rotation);
    else if (kind === 'position') this.view.setPosePositionMeters(this.values.position);
    else this.view.setPoseScale(this.values.scale);
  }

  private sync(): void {
    for (const kind of ['rotation', 'position', 'scale'] as const) for (const axis of axes) {
      const control = this.controls.get(`${kind}-${axis}`);
      if (!control) continue;
      const value = this.format(this.values[kind][axis], kind);
      control.range.value = value;
      if (document.activeElement !== control.number) control.number.value = value;
    }
    const r = this.values.rotation, p = this.values.position, s = this.values.scale;
    this.status.textContent =
      `Углы X ${this.format(r.x, 'rotation')}° · Y ${this.format(r.y, 'rotation')}° · Z ${this.format(r.z, 'rotation')}°\n` +
      `Позиция X ${this.format(p.x, 'position')} · Y ${this.format(p.y, 'position')} · Z ${this.format(p.z, 'position')}\n` +
      `Масштаб X ${this.format(s.x, 'scale')} · Y ${this.format(s.y, 'scale')} · Z ${this.format(s.z, 'scale')}`;
  }

  private reset(): void {
    this.values = {
      rotation: { ...this.defaults.rotation },
      position: { ...this.defaults.position },
      scale: { ...this.defaults.scale }
    };
    this.view.setPoseAnglesDegrees(this.values.rotation);
    this.view.resetPosePosition();
    this.view.setPoseScale(this.values.scale);
    this.sync();
    try { localStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
  }

  private async copy(): Promise<void> {
    const r = this.values.rotation, p = this.values.position, s = this.values.scale;
    const value = `Молоток — углы: X ${this.format(r.x, 'rotation')}°, Y ${this.format(r.y, 'rotation')}°, Z ${this.format(r.z, 'rotation')}°; ` +
      `положение: X ${this.format(p.x, 'position')}, Y ${this.format(p.y, 'position')}, Z ${this.format(p.z, 'position')}; ` +
      `масштаб: X ${this.format(s.x, 'scale')}, Y ${this.format(s.y, 'scale')}, Z ${this.format(s.z, 'scale')}`;
    try {
      await navigator.clipboard.writeText(value);
      this.status.textContent = 'Размер, углы и положение скопированы';
    } catch { this.status.textContent = value; }
  }

  private restore(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<Pose> | null;
      if (!saved) return;
      for (const kind of ['rotation', 'position', 'scale'] as const) {
        const values = saved[kind];
        if (!values || !axes.every(axis => Number.isFinite(values[axis]))) continue;
        for (const axis of axes) {
          const [min, max] = this.limits(kind, axis);
          this.values[kind] = {
            ...this.values[kind],
            [axis]: Math.max(min, Math.min(max, values[axis]))
          };
        }
        this.apply(kind);
      }
    } catch { /* Storage is optional. */ }
  }

  private persist(): void {
    try { localStorage.setItem(storageKey, JSON.stringify(this.values)); }
    catch { /* Storage is optional. */ }
  }

  private limits(kind: Kind, axis: Axis): readonly [number, number, number] {
    if (kind === 'rotation') return [-180, 180, 0.5];
    if (kind === 'position') return [axis === 'z' ? 0.1 : -2, axis === 'z' ? 4 : 2, 0.01];
    return [0.1, 3, 0.01];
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
