import { hudTexts, type HudLabel } from '../../data/localization/hudTexts';
import type { Language } from '../../data/settings/LanguageSettings';
import type { HudStyleName } from '../../data/settings/HudStyle';
import { iconButton } from './GameControls';
import { icon } from './gameIcons';
import '../hud.css';
import '../shipHud.css';

export function bindHudStyle(root:HTMLElement,initial:HudStyleName,save?:(style:HudStyleName)=>void){
  const select=root.querySelector<HTMLSelectElement>('[data-hud-style]')!;
  const buttons=root.querySelectorAll<HTMLButtonElement>('[data-preview-style]');
  const apply=(value:string)=>{
    const style=value==='ship'?'ship':'classic';
    root.dataset.style=select.value=style;
    for(const button of buttons)button.setAttribute('aria-pressed',String(style===button.dataset.previewStyle));
    return style;
  };
  apply(initial);
  select.onchange=()=>{
    const style=apply(select.value);
    save?.(style);
  };
  for(const button of buttons)button.onclick=()=>apply(button.dataset.previewStyle!);
}

export function hudLayout(frame:HTMLElement,signal:AbortSignal){
  const root=document.createElement('section');
  root.className='game-hud';
  const touch=matchMedia('(pointer:coarse)');
  root.classList.toggle('touch',touch.matches);
  touch.addEventListener('change',()=>{
    if(root.classList.contains('ui-test'))root.classList.toggle('touch',touch.matches);
  },{signal});
  root.innerHTML=`
      <section class="ut-player">
        <div class="ut-wallet">
          <span data-label="coins" data-title="coins">${icon('coin')}<b></b></span>
          <span data-label="experience" data-title="experience">${icon('star')}<b></b></span>
        </div>
      </section>
      <section class="ut-wave">
        <div class="ut-wave-row">
          <strong><span data-text="wave"></span> <span></span></strong>
          <span class="ut-enemies" data-title="remaining">${icon('skull')}<span data-text="remaining"></span> <span></span></span>
        </div>
        <span><span data-text="attackIn"></span> <b></b></span>
      </section>
      <div class="ut-actions">${iconButton('gear','settings')}${iconButton('exit','menu')}</div>
`;
  frame.append(root);
  // Both HUD layouts use a 16:9 design space. Observe the unscaled layout as
  // well as the frame so a change of input device also updates the scale.
  const fit=()=>{
    const bounds=frame.getBoundingClientRect();
    if(!bounds.width||!root.offsetWidth)return;
    const scale=Math.min(bounds.width/root.offsetWidth,bounds.height/root.offsetHeight);
    root.style.setProperty('--hud-scale',String(scale));
  };
  const resize=new ResizeObserver(fit);
  resize.observe(frame);
  resize.observe(root);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  fit();
  return root;
}

export function translateHud(root:HTMLElement,code:Language){
  root.lang=code;
  const t=hudTexts[code];
  for(const node of root.querySelectorAll<HTMLElement>('[data-text],[data-label],[data-title]')){
    const {text,label,title}=node.dataset;
    if(text)node.textContent=t[text as HudLabel];
    if(label)node.setAttribute('aria-label',t[label as HudLabel]);
    if(title)node.title=t[title as HudLabel];
  }
  return t;
}
