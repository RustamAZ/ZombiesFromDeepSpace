import type { SDK, Player } from 'ysdk';
import { browserStorage, type SaveStorage } from '../../data/profile/SaveStorage';
import { languageSettings } from '../../data/settings/LanguageSettings';
import { CloudSaves } from './CloudSaves';
import { yandexConfig as config } from './config';

function bounded<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([promise, new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Yandex SDK timeout')), config.timeoutMs);
  })]).finally(() => clearTimeout(timer));
}

async function loadSdk() {
  if (typeof YaGames === 'undefined') {
    if (import.meta.env.DEV && !new URLSearchParams(location.search).has('ysdk')) return;
    const script = document.createElement('script');
    script.src = config.sdkPath;
    script.async = true;
    try {
      await bounded(new Promise<void>((resolve, reject) => {
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Cannot load /sdk.js'));
        document.head.append(script);
      }));
    } finally { script.remove(); }
  }
  return bounded(YaGames.init());
}

export class YandexPlatform {
  private saves?: CloudSaves;
  private player?: Player;
  private sdkPaused = false;
  private cancelVideo?: () => void;
  private playing = false;
  private reported = false;
  private disposed = false;
  private lastScore = 0;
  private pendingScore = 0;
  private scoreTimer?: ReturnType<typeof setTimeout>;
  private nextScoreAt = 0;
  onPauseChanged?: (paused: boolean) => void;
  get storage(): SaveStorage { return this.saves ?? browserStorage; }
  get paused() { return this.sdkPaused || !!this.cancelVideo || document.hidden; }
  get authorized() { return !!this.player?.isAuthorized(); }
  get connected() { return !!this.player; }
  get offline() { return !!this.sdk && !this.saves?.online; }
  get rewarded() { return this.sdk?.adv?.showRewardedVideo ? this.showVideo : undefined; }

  static async init() {
    let sdk: SDK | undefined;
    try { sdk = await loadSdk(); }
    catch (error) { console.warn('Using local game profile', error); }
    const platform = new YandexPlatform(sdk);
    if (sdk) {
      languageSettings.applyDefault(sdk.environment.i18n.lang === 'ru' ? 'ru' : 'en');
      try { await platform.connect(sdk); }
      catch (error) { console.warn('Yandex player unavailable', error); }
    }
    return platform;
  }
  private constructor(private readonly sdk?: SDK) {
    sdk?.on('game_api_pause', this.pause);
    sdk?.on('game_api_resume', this.resume);
    document.addEventListener('visibilitychange', this.sync);
  }
  private async connect(sdk: SDK) {
    const player = await bounded(sdk.getPlayer());
    const saves = await CloudSaves.load(player, bounded);
    if (this.disposed) return saves.dispose();
    this.player = player;
    this.saves = saves;
  }
  ready() {
    this.sync();
    this.sdk?.features.LoadingAPI?.ready();
    void this.sdk?.adv?.showBannerAdv?.().catch(error => console.warn('Banner unavailable', error));
  }
  private pause = () => { this.sdkPaused = true; this.sync(); };
  private resume = () => { this.sdkPaused = false; this.sync(); };
  private sync = () => {
    this.onPauseChanged?.(this.paused);
    this.reportPlaying();
  };
  setPlaying(playing: boolean) {
    if (this.playing === playing) return;
    this.playing = playing;
    this.reportPlaying();
  }
  private reportPlaying() {
    const active = this.playing && !this.paused && !this.disposed;
    if (active === this.reported) return;
    this.reported = active;
    const gameplay = this.sdk?.features.GameplayAPI;
    if (active) gameplay?.start();
    else gameplay?.stop();
  }

  private showVideo = (): Promise<boolean> => {
    const sdk = this.sdk;
    if (!sdk || this.disposed || this.paused) return Promise.resolve(false);
    return new Promise(resolve => {
      let rewarded = false;
      const finish = (success: boolean) => {
        if (this.cancelVideo !== cancel) return;
        this.cancelVideo = undefined;
        this.sync();
        resolve(success);
      };
      const cancel = () => finish(false);
      this.cancelVideo = cancel;
      this.sync();
      try {
        sdk.adv.showRewardedVideo({callbacks: {
          onRewarded: () => { rewarded = true; },
          onClose: () => finish(rewarded),
          onError: cancel
        }});
      } catch { cancel(); }
    });
  };

  submitExperience(xp: number) {
    if (!this.authorized || this.offline || this.disposed || xp <= this.lastScore) return;
    this.pendingScore = Math.max(this.pendingScore, Math.floor(xp));
    if (this.scoreTimer || this.pendingScore === this.lastScore) return;
    this.scoreTimer = setTimeout(async () => {
      const score = this.pendingScore;
      try {
        if (this.sdk && await this.sdk.isAvailableMethod('leaderboards.setScore') && !this.disposed) {
          await this.sdk.leaderboards.setScore(config.leaderboard, score);
          this.lastScore = score;
        }
      } catch (error) { console.warn('Leaderboard unavailable', error); }
      this.nextScoreAt = Date.now() + 1100;
      this.scoreTimer = undefined;
      if (this.pendingScore > score) this.submitExperience(this.pendingScore);
    }, Math.max(0, this.nextScoreAt - Date.now()));
  }
  flush() { return this.saves?.flush(); }
  dispose() {
    this.disposed = true;
    this.onPauseChanged = undefined;
    this.cancelVideo?.();
    this.reportPlaying();
    this.saves?.dispose();
    clearTimeout(this.scoreTimer);
    document.removeEventListener('visibilitychange', this.sync);
    this.sdk?.off('game_api_pause', this.pause);
    this.sdk?.off('game_api_resume', this.resume);
    void this.sdk?.adv?.hideBannerAdv?.().catch(() => {});
  }
}
