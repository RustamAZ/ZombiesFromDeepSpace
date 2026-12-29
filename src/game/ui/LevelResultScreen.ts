import { texts } from './texts';
import { levelTexts } from './levelTexts';
import { languageSettings } from '../data/settings/LanguageSettings';
import { rewardButton } from './rewardButton';

export class LevelResultScreen {
  private readonly root=document.createElement('div');
  constructor(completed:boolean,proceed:()=>void,menu:()=>void,
    rescue?:{claim:()=>Promise<boolean>;resume:()=>void}) {
    this.root.className='defeat-screen';
    this.root.setAttribute('role','dialog');
    this.root.setAttribute('aria-modal','true');
    const title=document.createElement('h2');
    title.textContent=completed?levelTexts.complete:texts.defeat;
    const description=document.createElement('p');
    description.textContent=completed?levelTexts.completeBody:'';
    const primary=document.createElement('button');
    primary.textContent=completed?levelTexts.playMain:texts.restart;
    primary.addEventListener('click',proceed);
    const back=document.createElement('button'); back.textContent=levelTexts.menu;
    back.addEventListener('click',menu);
    this.root.append(title,description,primary,back);
    if(rescue){
      const ru=languageSettings.language==='ru';
      const video=rewardButton(ru?'Завершить волну за видео':'Clear wave for video',rescue.claim,()=>{
        title.textContent=ru?'Волна отбита!':'Wave repelled!';
        const resume=document.createElement('button');
        resume.textContent=texts.continue;
        resume.onclick=rescue.resume;
        this.root.replaceChildren(title,resume);
        resume.focus();
      });
      primary.before(video);
    }
    document.querySelector('#workshop')!.append(this.root);
    primary.focus();
  }
  dispose():void { this.root.remove(); }
}
