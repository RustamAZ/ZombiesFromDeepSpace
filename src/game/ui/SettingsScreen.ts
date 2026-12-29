import type { GameAudio } from '../systems/audio/GameAudio';
import type { LookSensitivity } from '../systems/input/LookSensitivity';
import { graphicsSettings } from '../data/settings/GraphicsSettings';
import { languages,languageSettings } from '../data/settings/LanguageSettings';
import { gameDialogs } from './components/GameDialogs';
import { bindHudStyle,translateHud } from './components/HudLayout';
import { hudStyle } from '../data/settings/HudStyle';
import { hudTexts } from '../data/localization/hudTexts';
import type { AudioMixer } from './debug/AudioMixer';

export class SettingsScreen {
  private readonly settings:HTMLDialogElement;
  private readonly exit:HTMLDialogElement;
  private readonly unsubscribeGraphics:()=>void;
  private readonly unsubscribeLanguage:()=>void;
  private mixer?: AudioMixer;

  constructor(root:HTMLElement,audio:GameAudio,sensitivity:LookSensitivity,
    pause:(exit:boolean)=>void,onContinue:()=>void,onMenu:()=>void,unstuck:()=>boolean) {
    const touch=root.classList.contains('touch');
    const mode=touch?'mobile':'desktop';
    const {settings,exit}=gameDialogs(touch,{
      sound:Math.round(audio.soundVolume*100),
      music:Math.round(audio.musicVolume*100),
      sensitivity:sensitivity.percent(mode)
    });
    this.settings=settings;
    this.exit=exit;
    root.append(settings,exit);
    if (import.meta.env.DEV && audio.mix && !new URLSearchParams(location.search).has('a1')) {
      const button = document.createElement('button');
      button.className = 'gc-button';
      button.textContent = 'DEV · Микшер · F4';
      button.onclick = () => void this.toggleMixer(audio);
      settings.querySelector('footer')!.before(button);
    }
    bindHudStyle(root,hudStyle.current,style=>hudStyle.set(style));
    const [sound,music,look]=settings.querySelectorAll<HTMLInputElement>('input[type=range]');
    sound.id='sound-volume';
    sound.addEventListener('input',()=>audio.setSoundVolume(sound.valueAsNumber/100));
    sound.onchange=()=>audio.play('coin');
    music.id='music-volume';
    music.addEventListener('input',()=>audio.setMusicVolume(music.valueAsNumber/100));
    look.id='look-'+mode;
    look.addEventListener('input',()=>sensitivity.setPercent(mode,look.valueAsNumber));
    const toggle=settings.querySelector<HTMLInputElement>('.gc-toggle')!;
    toggle.id='simplified-graphics';
    this.unsubscribeGraphics=graphicsSettings.subscribe(value=>{toggle.checked=value;});
    toggle.onchange=()=>graphicsSettings.setSimplified(toggle.checked);
    const language=settings.querySelector('select')!;
    language.id='sign-language';
    language.onchange=()=>languageSettings.set(languages[language.selectedIndex].code);
    this.unsubscribeLanguage=languageSettings.subscribe(code=>{
      language.value=code;
      translateHud(root,code);
    });

    root.querySelector<HTMLButtonElement>('[data-icon=gear]')!.onclick=()=>pause(false);
    root.querySelector<HTMLButtonElement>('[data-icon=exit]')!.onclick=()=>pause(true);
    const resume=()=>{this.close();onContinue();};
    const recover=settings.querySelector<HTMLButtonElement>('[data-unstuck]')!;
    recover.onclick=()=>{
      if(unstuck())resume();
      else recover.textContent=hudTexts[languageSettings.language].unstuckFailed;
    };
    settings.onclose=()=>{recover.textContent=hudTexts[languageSettings.language].unstuck;};
    settings.querySelector<HTMLButtonElement>('[data-continue]')!.onclick=resume;
    settings.querySelector<HTMLButtonElement>('[data-icon=close]')!.onclick=resume;
    settings.oncancel=event=>{event.preventDefault();resume();};
    settings.querySelector<HTMLButtonElement>('[data-menu]')!.onclick=()=>this.open(true);
    exit.querySelector<HTMLButtonElement>('[data-exit]')!.onclick=()=>{this.close();onMenu();};
    exit.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick=()=>this.open();
    exit.querySelector<HTMLButtonElement>('[data-icon=close]')!.onclick=()=>this.open();
    exit.oncancel=event=>{event.preventDefault();this.open();};
  }

  async toggleMixer(audio: GameAudio) {
    if (!import.meta.env.DEV || !this.settings.open || !audio.mix) return;
    if (this.mixer?.isOpen) return this.mixer.close();
    const {AudioMixer} = await import('./debug/AudioMixer');
    if (!this.settings.open) return;
    this.mixer ??= new AudioMixer(audio);
    this.mixer.show();
  }

  get isOpen(){return this.settings.open||this.exit.open;}
  open(confirm=false){
    document.body.classList.add('settings-open');
    (confirm?this.settings:this.exit).close();
    (confirm?this.exit:this.settings).showModal();
  }
  close(){
    this.mixer?.close();
    this.settings.close();
    this.exit.close();
    document.body.classList.remove('settings-open');
  }
  dispose(){
    this.close();
    this.mixer?.dispose();
    this.unsubscribeGraphics();
    this.unsubscribeLanguage();
    this.settings.remove();
    this.exit.remove();
  }
}
