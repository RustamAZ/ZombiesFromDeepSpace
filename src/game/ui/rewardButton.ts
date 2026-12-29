import { languageSettings } from '../data/settings/LanguageSettings';

export function rewardButton(label:string, claim:()=>Promise<boolean>, done:()=>void) {
  const button=document.createElement('button');
  button.type='button';
  button.className='reward-video';
  button.textContent='▶ '+label;
  button.onclick=async ()=>{
    if(button.disabled)return;
    const ru=languageSettings.language==='ru';
    const controls=button.parentElement!.querySelectorAll<HTMLButtonElement>('button:enabled');
    controls.forEach(control=>control.disabled=true);
    button.textContent=ru?'Загрузка видео…':'Loading video…';
    let success=false;
    try {success=await claim();}
    catch(error){console.warn('Video unavailable',error);}
    if(!button.isConnected)return;
    controls.forEach(control=>control.disabled=false);
    if(success){
      button.remove();
      done();
    }else{
      button.textContent=ru?'▶ Повторить просмотр':'▶ Retry video';
    }
  };
  return button;
}
