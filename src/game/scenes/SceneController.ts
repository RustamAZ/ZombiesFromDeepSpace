import { RunRepository } from '../data/profile/RunCheckpoint';
import { Campaign } from '../systems/run/Campaign';
import { campaignLevel } from '../levels/campaign/config';
import { CampaignDialogs } from '../ui/navigation/CampaignDialogs';
import { languageSettings } from '../data/settings/LanguageSettings';
import { LevelSession } from '../levels/LevelSession';
import { levels } from '../levels/LevelRegistry';
import type { LevelId } from '../levels/LevelDefinition';
import { ProfileStore } from '../data/profile/ProfileStore';
import { levelTexts } from '../ui/levelTexts';
import { texts } from '../ui/texts';
import { GameAudio } from '../systems/audio/GameAudio';
import { FullscreenController } from '../platform/FullscreenController';
import { requestMouseLock } from '../systems/input/requestMouseLock';

type TestScene = 'ui-test' | 'audio-test';

export class SceneController {
  private readonly menu = document.querySelector<HTMLElement>('#main-menu')!;
  private readonly frame = document.querySelector<HTMLElement>('#game-frame')!;
  private readonly workshop = document.querySelector<HTMLElement>('#workshop')!;
  private readonly canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
  private readonly startButton = document.querySelector<HTMLButtonElement>('#start-game')!;
  private readonly menuStatus = document.querySelector<HTMLElement>('#menu-status')!;
  private readonly status = document.querySelector<HTMLElement>('#status')!;
  private readonly events = new AbortController();
  private readonly fullscreen = new FullscreenController(this.events.signal);
  private readonly audio = new GameAudio();
  private state: 'menu' | 'loading' | 'workshop' | TestScene = 'menu';
  private preview?: { dispose(): void };
  private readonly runs=new RunRepository();
  private readonly dialogs=new CampaignDialogs();
  private game?: LevelSession;
  private readonly store = new ProfileStore();
  private readonly levelButtons = new Map<LevelId, HTMLButtonElement>([
    ['tutorial', document.querySelector<HTMLButtonElement>('#start-tutorial')!],
    ['stressTest', document.querySelector<HTMLButtonElement>('#start-stress-test')!]
  ]);

  constructor() {
    document.title=texts.documentTitle;
    document.querySelector<HTMLElement>('#game-title')!.textContent=texts.gameTitle;
    this.workshop.setAttribute('aria-label',texts.gameSceneLabel);
    this.canvas.setAttribute('aria-label',texts.canvasLabel);
    document.querySelector<HTMLButtonElement>('#play-button')!.textContent=texts.continue;
    this.showMenu();
    // The performance harness injects its own hidden fixture buttons.
    for(const id of ['firstLevel','secondLevel','thirdLevel'] as const){
      const button=document.querySelector<HTMLButtonElement>('#start-'+id.replace('Level','-level'));
      if(button)this.levelButtons.set(id,button);
    }
    const preview=location.hash.slice(1);
    if (preview==='ui-test' || preview==='audio-test') void this.openPreview(preview);
    this.bindButton(this.startButton, touch => this.start(touch));
    for (const [id, button] of this.levelButtons) this.bindButton(button, touch => this.start(touch, id));
    window.addEventListener('pagehide',()=>this.store.save(),{signal:this.events.signal});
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

  private bindButton(button: HTMLButtonElement, action: (touch: boolean) => Promise<void>): void {
    let touch = false;
    const opts = { signal: this.events.signal };
    button.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; }, opts);
    button.addEventListener('click', () => { void action(touch); touch = false; }, opts);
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
    for (const [id, button] of this.levelButtons) {
      button.disabled = levels[id].requiresTutorial && !this.store.player.tutorialCompleted;
      button.textContent = !ru && id==='tutorial' ? 'Tutorial' : !ru && id==='stressTest' ? 'Stress test' : levelTexts[id];
    }
    this.menuStatus.textContent = this.status.textContent = '';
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

  private async start(touch: boolean, requested?:LevelId, campaign?:Campaign): Promise<void> {
    if (this.state !== 'menu') return;
    if(!requested && !campaign){
      try{
        const saved=this.runs.load();
        if(!saved){
          this.dialogs.choose(this.store.player.unlockedModules,kind=>
            void this.start(touch,undefined,new Campaign(this.store.player,this.runs,undefined,kind)));
          return;
        }
        campaign=new Campaign(this.store.player,this.runs,saved);
      }catch(error){
        console.error(error);
        this.menuStatus.textContent=languageSettings.language==='ru'?'Не удалось прочитать забег. Сохранение оставлено без изменений.':'Cannot read run. The save is unchanged.';
        return;
      }
    }
    const level=campaign ? campaignLevel(campaign) : levels[requested!];
    if (level.requiresTutorial && !this.store.player.tutorialCompleted) return;
    this.audio.unlock();
    this.state = 'loading';
    this.startButton.disabled = true;
    for (const button of this.levelButtons.values()) button.disabled = true;
    this.startButton.textContent = texts.loading;
    this.workshop.hidden = false;
    try {
      const lock = !touch && typeof this.canvas.requestPointerLock==='function'
        ? requestMouseLock(this.canvas).catch(() => {}) : Promise.resolve();
      this.fullscreen.request();
      if (this.events.signal.aborted) return;
      const game = await LevelSession.create(this.canvas,this.audio,level,this.store.player,completed=>{
        this.backToMenu();
        void this.start(touch,campaign || (requested==='tutorial' && completed) ? undefined : requested);
      },()=>this.backToMenu(),()=>this.store.save());
      if (this.events.signal.aborted) { game.dispose(); return; }
      this.game = game;
      await lock;
      if (this.events.signal.aborted) return;
      this.menu.hidden = true;
      this.state = 'workshop';
      if (touch || document.pointerLockElement === this.canvas) await game.play(touch);
      game.start();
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

  private backToMenu():void {
    this.game?.dispose(); this.game=undefined;
    if (document.pointerLockElement===this.canvas) document.exitPointerLock();
    document.body.classList.remove('playing','touch-playing');
    this.store.save();
    this.showMenu();
  }

  dispose(): void {
    this.events.abort();
    this.dialogs.dispose();
    this.preview?.dispose();
    this.game?.dispose();
    this.store.save();
    this.audio.dispose();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    document.body.classList.remove('playing','touch-playing');
  }
}
