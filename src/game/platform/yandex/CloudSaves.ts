import type { Player } from 'ysdk';
import { profileKey } from '../../data/profile/ProfileRepository';
import { readPlayerData } from '../../data/profile/PlayerProfileData';
import { RunRepository, runKey } from '../../data/profile/RunCheckpoint';
import { browserStorage, type SaveStorage } from '../../data/profile/SaveStorage';
import { yandexConfig as config } from './config';

// The profile and its last safe ship must travel together, including a cleared run.
type Snapshot = { version: 1; updatedAt: number; profile: string | null; run: string | null };
const ownerKey = 'kubotseh-import-owner';

function validate(value: unknown): Snapshot {
  const data = value as Snapshot;
  if (data?.version !== 1 || !Number.isSafeInteger(data.updatedAt) || data.updatedAt < 0 ||
      (data.profile !== null && (typeof data.profile !== 'string' || !readPlayerData(JSON.parse(data.profile)))) ||
      (data.run !== null && typeof data.run !== 'string')) throw new Error('Unsupported Yandex save');
  if (data.run !== null) RunRepository.parse(data.run);
  return data;
}

function read(key: string) {
  try { return browserStorage.getItem(key); } catch { return null; }
}

function readSnapshot(key: string) {
  const raw = read(key);
  if (!raw) return;
  try { return validate(JSON.parse(raw)); }
  catch (error) { console.warn('Ignoring invalid cached Yandex save', error); }
}

export class CloudSaves implements SaveStorage {
  private timer?: ReturnType<typeof setTimeout>;
  private writing?: Promise<void>;
  private nextWrite = 0;
  private dirty = false;
  private disposed = false;
  private constructor(private readonly player: Player, private readonly key: string,
    private data: Snapshot, readonly online: boolean) {}

  static async load(player: Player, timeout: <T>(p: Promise<T>) => Promise<T>) {
    const id = player.getUniqueID();
    if (!id) throw new Error('Missing player ID');
    const key = 'kubotseh-ysdk-v1-' + id;
    const cached = readSnapshot(key);
    let cloud: Snapshot | undefined;
    let online = false;
    try {
      const { kubotseh } = await timeout(player.getData(['kubotseh']));
      if (kubotseh !== undefined) cloud = validate(kubotseh);
      online = true;
    } catch (error) {
      // Never overwrite an unreadable or newer-format cloud save.
      console.warn('Cloud save unavailable', error);
    }
    // A new offline session on an unfamiliar device cannot supersede an unseen cloud save.
    const offlineKey = key + '-offline';
    const fallback = !cached && !cloud ? readSnapshot(offlineKey) : undefined;
    let data = cached && (!cloud || cached.updatedAt > cloud.updatedAt) ? cached : cloud ?? fallback;
    if (!data) {
      const legacy = !read(ownerKey) && online;
      data = validate({version: 1, updatedAt: Date.now(),
        profile: legacy ? read(profileKey) : null, run: legacy ? read(runKey) : null});
    }
    const saves = new CloudSaves(player, !online && !cached ? offlineKey : key, data, online);
    if (online || cached) {
      saves.cache();
      if (online && read(offlineKey) && read(key)) {
        try { browserStorage.removeItem(offlineKey); } catch { /* Storage unavailable. */ }
      }
      if (online && !read(ownerKey)) {
        try { browserStorage.setItem(ownerKey, id); } catch { /* Cloud only. */ }
      }
      if (online && data !== cloud && (cached || data.profile || data.run)) saves.schedule();
    }
    return saves;
  }

  private field(key: string) {
    if (key === profileKey) return 'profile';
    if (key === runKey) return 'run';
    throw new Error('Unexpected save key');
  }
  getItem(key: string) { return this.data[this.field(key)]; }
  removeItem(key: string) { this.change(key, null); }
  setItem(key: string, value: string) { this.change(key, value); }

  private change(key: string, value: string | null) {
    const field = this.field(key);
    if (this.data[field] === value || this.disposed) return;
    this.data = {...this.data, [field]: value, updatedAt: Math.max(Date.now(), this.data.updatedAt + 1)};
    this.cache();
    if (this.online) this.schedule();
  }
  private cache() {
    try { browserStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* Cloud only. */ }
  }
  private schedule(delay: number = config.saveDelayMs) {
    this.dirty = true;
    if (this.timer || this.disposed) return;
    this.timer = setTimeout(() => void this.flush(), Math.max(delay, this.nextWrite - Date.now()));
  }
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.writing) {
      await this.writing;
      if (this.dirty && !this.timer) await this.flush();
      return;
    }
    if (!this.dirty) return;
    this.dirty = false;
    const payload = {kubotseh: this.data};
    if (new TextEncoder().encode(JSON.stringify(payload)).length > config.maxCloudBytes) {
      console.warn('Save exceeds Yandex storage limit, kept on device');
      return;
    }
    this.nextWrite = Date.now() + config.minSaveIntervalMs;
    this.writing = this.upload(payload);
    await this.writing;
    this.writing = undefined;
  }
  private async upload(payload: { kubotseh: Snapshot }) {
    try { await this.player.setData(payload, true); }
    catch (error) {
      console.warn('Yandex save failed', error);
      if (!this.disposed) this.schedule(config.retryDelayMs);
    }
  }
  dispose() {
    this.disposed = true;
    void this.flush();
  }
}
