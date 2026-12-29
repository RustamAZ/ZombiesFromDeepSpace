import { RunRepository } from '../data/profile/RunCheckpoint';
import { Campaign } from '../systems/run/Campaign';
import { campaignLevel } from '../levels/campaign/config';
import { sandboxLevel } from '../levels/sandbox/config';
import type { SandboxRun } from '../levels/sandbox/SandboxRun';
import { PlayerProfile } from '../data/profile/PlayerProfile';
import { CampaignDialogs } from '../ui/navigation/CampaignDialogs';
import { languageSettings } from '../data/settings/LanguageSettings';
import { LevelSession } from '../levels/LevelSession';
import type { RefitPose } from '../levels/LevelResult';
import { levels } from '../levels/LevelRegistry';
import type { LevelId } from '../levels/LevelDefinition';
import { ProfileStore } from '../data/profile/ProfileStore';
import { LocalProfileRepository } from '../data/profile/ProfileRepository';
import type { YandexPlatform } from '../platform/yandex/YandexPlatform';
import { levelTexts } from '../ui/levelTexts';
import { texts } from '../ui/texts';
import { GameAudio } from '../systems/audio/GameAudio';
import { bindButtonSounds } from '../ui/bindButtonSounds';
import { FullscreenController } from '../platform/FullscreenController';
import { requestMouseLock } from '../systems/input/requestMouseLock';

type TestScene = 'ui-test' | 'audio-test';

export class SceneController {
  private readonly menu = document.querySelector<HTMLElement>('#main-menu')!;
  private readonly frame = document.querySelector<HTMLElement>('#game-frame')!;
  private readonly workshop = document.querySelector<HTMLElement>('#workshop')!;
  private readonly canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
  private readonly startButton = document.querySelector<HTMLButtonElement>('#start-game')!;
  private readonly newRunButton = document.querySelector<HTMLButtonElement>('#new-run')!;
  private readonly menuStatus = document.querySelector<HTMLElement>('#menu-status')!;
  private readonly status = document.querySelector<HTMLElement>('#status')!;
  private readonly events = new AbortController();
  private readonly fullscreen = new FullscreenController(this.events.signal);
  private readonly audio = new GameAudio();
  private state: 'menu' | 'loading' | 'workshop' | TestScene = 'menu';
  private preview?: { dispose(): void };
  private readonly runs: RunRepository;
  private readonly dialogs=new CampaignDialogs();
  private game?: LevelSession;
  private readonly store: ProfileStore;
  private readonly levelButtons = new Map<LevelId, HTMLButtonElement>([
    ['tutorial', document.querySelector<HTMLButtonElement>('#start-tutorial')!],
    ['sandbox', document.querySelector<HTMLButtonElement>('#start-sandbox')!],
    ['stressTest', document.querySelector<HTMLButtonElement>('#start-stress-test')!]
  ]);

  constructor(private readonly platform: YandexPlatform) {
    this.runs = new RunRepository(platform.storage);
    this.store = new ProfileStore(new LocalProfileRepository(undefined, platform.storage));
    platform.onPauseChanged = paused => {
      this.audio.setSuspended(paused);
      this.game?.setSuspended(paused);
    };
    platform.submitExperience(this.store.player.experience);
    document.title=texts.documentTitle;
    document.querySelector<HTMLElement>('#game-title')!.textContent=texts.gameTitle;
    this.workshop.setAttribute('aria-label',texts.gameSceneLabel);
    this.canvas.setAttribute('aria-label',texts.canvasLabel);
    document.querySelector<HTMLButtonElement>('#play-button')!.textContent=texts.continue;
    this.showMenu();
    bindButtonSounds(document,()=>void this.audio.playUiClick(),this.events.signal);
    this.menu.addEventListener('click',()=>this.audio.unlock(),{capture:true,signal:this.events.signal});
    // The performance harness injects its own hidden fixture buttons.
    for(const id of ['firstLevel','secondLevel','thirdLevel'] as const){
      const button=document.querySelector<HTMLButtonElement>('#start-'+id.replace('Level','-level'));
      if(button)this.levelButtons.set(id,button);
    }
    const preview=location.hash.slice(1);
    if (preview==='ui-test' || preview==='audio-test') void this.openPreview(preview);
    this.bindButton(this.startButton, touch => this.start(touch));
    this.bindButton(this.newRunButton, touch => this.chooseNewRun(touch,true));
    for (const [id, button] of this.levelButtons) this.bindButton(button, touch => this.start(touch, id));
    const checkpoint = () => {
      this.game?.saveCheckpoint();
      this.saveProfile();
      void platform.flush();
    };
    window.addEventListener('pagehide',checkpoint,{signal:this.events.signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();},{signal:this.events.signal});
    this.frame.addEventListener('contextmenu',event=>event.preventDefault(),{signal:this.events.signal});
    const preventGesture=(event:Event)=>event.preventDefault();
    this.frame.addEventListener('gesturestart',preventGesture,{passive:false,signal:this.events.signal});
    this.frame.addEventListener('gesturechange',preventGesture,{passive:false,signal:this.events.signal});
    this.frame.addEventListener('gestureend',preventGesture,{passive:false,signal:this.events.signal});
    this.frame.addEventListener('touchmove',event=>{
      if (event.touches.length>1) event.preventDefault();
    },{passive:false,signal:this.events.signal});
    document.addEventListener('fullscreenchange',()=>{
      requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
    },{signal:this.events.signal});
    window.visualViewport?.addEventListener('resize',()=>{
      requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
    },{signal:this.events.signal});
    this.bindButton(document.querySelector<HTMLButtonElement>('#play-button')!, async touch => {
      if (this.state !== 'workshop') return;
      try {
        this.audio.unlock();
        const play=this.game?.play(touch);
        this.fullscreen.request();
        await play;
        this.status.textContent = '';
      } catch {
        this.status.textContent = texts.pointerLockError;
      }
    });
  }

  private bindButton(button: HTMLButtonElement, action: (touch: boolean) => void | Promise<void>): void {
    let touch = false;
    const opts = { signal: this.events.signal };
    button.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; }, opts);
    button.addEventListener('click', () => { void action(touch); touch = false; }, opts);
  }

  private saveProfile() {
    this.store.save();
    this.platform.submitExperience(this.store.player.experience);
  }

  private showMenu(): void {
    this.state = 'menu';
    this.menu.hidden = false;
    this.workshop.hidden = true;
    this.startButton.disabled = false;
    const ru=languageSettings.language==='ru';
    let resume=false;
    try{resume=!!this.runs.load();}catch { /* Report load errors when the player starts. */ }
    this.startButton.textContent=resume?(ru?'Продолжить забег':'Continue run'):(ru?'Начать игру':'Start game');
    this.newRunButton.hidden=!resume;
    this.newRunButton.disabled=false;
    this.newRunButton.textContent=ru?'Начать новый забег':'Start new run';
    for (const [id, button] of this.levelButtons) {
      button.disabled = levels[id].requiresTutorial && !this.store.player.tutorialCompleted;
      button.textContent = !ru && id==='sandbox' ? 'Dev Sandbox' : !ru && id==='tutorial' ? 'Tutorial' : !ru && id==='stressTest' ? 'Stress test' : levelTexts[id];
    }
    this.menuStatus.textContent = this.status.textContent = '';
    if (this.platform.offline) this.menuStatus.textContent = ru ? 'Облако недоступно. Прогресс хранится на устройстве.' : 'Cloud unavailable. Progress is saved on this device.';
    else if (this.platform.connected) this.menuStatus.textContent =
      (this.platform.authorized ? (ru ? 'Яндекс Игры' : 'Yandex Games') : (ru ? 'Гость' : 'Guest')) + ' · ' + this.store.player.experience + ' XP';
  }

  private async openPreview(name: TestScene): Promise<void> {
    if (this.state !== 'menu') return;
    this.state = 'loading';
    try {
      const Preview = name==='ui-test' ? (await import('./UiTestScene')).UiTestScene
        : (await import('./AudioTestScene')).AudioTestScene;
      if (this.events.signal.aborted) return;
      this.preview = new Preview(this.frame, () => {
        this.preview?.dispose();
        this.preview = undefined;
        if (location.hash === '#'+name) history.replaceState(history.state, '', location.pathname + location.search);
        this.showMenu();
        this.startButton.focus();
      });
      this.menu.hidden = true;
      this.state = name;
    } catch (error) {
      console.error('Failed to load '+name, error);
      this.showMenu();
      this.menuStatus.textContent = texts.loadError;
    }
  }

  private chooseNewRun(touch:boolean,replace:boolean):void {
    if(this.state!=='menu' || this.dialogs.isOpen)return;
    // Keep the previous checkpoint until the new session saves its starting ship.
    this.dialogs.choose(this.store.player.unlockedModules,kind=>
      void this.start(touch,undefined,new Campaign(this.store.player,this.runs,undefined,kind)),replace);
  }

  private async start(touch: boolean, requested?:LevelId, campaign?:Campaign, sandbox?:SandboxRun, refit?:RefitPose): Promise<void> {
    if (this.state !== 'menu') return;
    if((!requested || requested==='tutorial') && !campaign){
      try{
        const saved=this.runs.load();
        if(requested==='tutorial' || (!saved && !this.store.player.tutorialCompleted)){
          requested='tutorial';
          const training=new Campaign(this.store.player,this.runs);
          if(saved)return this.dialogs.confirmTutorial(()=>void this.start(touch,'tutorial',training));
          campaign=training;
        }else if(saved)campaign=new Campaign(this.store.player,this.runs,saved);
        else return this.chooseNewRun(touch,false);
      }catch(error){
        console.error(error);
        if(refit)this.showMenu();
        this.menuStatus.textContent=languageSettings.language==='ru'?'Не удалось прочитать забег. Сохранение оставлено без изменений.':'Cannot read run. The save is unchanged.';
        return;
      }
    }
    const level=requested==='sandbox' ? sandboxLevel(sandbox) :
      requested==='tutorial' ? {...levels.tutorial,campaign} : campaign ? campaignLevel(campaign) : levels[requested!];
    if (level.requiresTutorial && !this.store.player.tutorialCompleted) return;
    this.audio.unlock();
    this.state = 'loading';
    this.startButton.disabled = true;
    this.newRunButton.disabled = true;
    for (const button of this.levelButtons.values()) button.disabled = true;
    this.startButton.textContent = texts.loading;
    this.workshop.hidden = false;
    try {
      const autoPlay = !level.sandbox || level.sandbox.replay;
      const lock = autoPlay && !touch && typeof this.canvas.requestPointerLock==='function'
        ? requestMouseLock(this.canvas).catch(() => {}) : Promise.resolve();
      this.fullscreen.request();
      if (this.events.signal.aborted) return;
      const profile=level.sandbox ? new PlayerProfile() : this.store.player;
      const game = await LevelSession.create(this.canvas,this.audio,level,profile,(completed,pose)=>{
        this.backToMenu(!level.sandbox);
        if(pose){
          this.menu.hidden=true;
          this.status.classList.add('ship-refit');
          this.status.textContent=languageSettings.language==='ru'?'Перестыковка модулей…':'Reconnecting modules…';
          void this.start(pose.touch,undefined,undefined,undefined,pose).finally(()=>{
            this.status.classList.remove('ship-refit');
            this.status.textContent='';
          });
          return;
        }
        if(level.sandbox)return void this.start(touch,'sandbox',undefined,level.sandbox);
        void this.start(touch,requested==='tutorial' && !completed ? 'tutorial' : campaign ? undefined : requested);
      },()=>this.backToMenu(!level.sandbox),()=>{if(!level.sandbox)this.saveProfile();},this.platform.rewarded);
      if (this.events.signal.aborted) { game.dispose(); return; }
      this.game = game;
      game.setSuspended(this.platform.paused);
      if(refit)game.resumeRefit(refit);
      await lock;
      if (this.events.signal.aborted) return;
      this.menu.hidden = true;
      this.state = 'workshop';
      if (autoPlay && (touch || document.pointerLockElement === this.canvas)) await game.play(touch);
      game.start(playing => this.platform.setPlaying(playing));
    } catch (error) {
      console.error('Failed to load game scene',error);
      if (this.events.signal.aborted) return;
      this.game?.dispose();
      this.game = undefined;
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      this.showMenu();
      this.menuStatus.textContent = texts.loadError;
    }
  }

  private backToMenu(save=true):void {
    this.platform.setPlaying(false);
    this.game?.dispose(); this.game=undefined;
    if (document.pointerLockElement===this.canvas) document.exitPointerLock();
    document.body.classList.remove('playing','touch-playing');
    if(save)this.saveProfile();
    this.showMenu();
  }

  dispose(): void {
    this.events.abort();
    this.dialogs.dispose();
    this.preview?.dispose();
    this.game?.dispose();
    this.store.save();
    this.platform.dispose();
    this.audio.dispose();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    document.body.classList.remove('playing','touch-playing');
  }
}
