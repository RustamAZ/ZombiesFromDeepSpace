export async function runScenario(gameModule) {
  const {FirstPersonGame}=await import(gameModule);
  const create=FirstPersonGame.create;
  let game;
  FirstPersonGame.create=async function(...args) {return game=await create.apply(this,args);};
  const start=document.querySelector('#start-stress-test');
  start.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));
  start.click();
  while(!game?.engine.activeRenderLoops.length) await new Promise(requestAnimationFrame);
  game.engine.stopRenderLoop();
  const {audio,hud:{root}}=game;
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  root.querySelector('[data-icon=gear]').click();
  const dialog=root.querySelector('dialog[open]');
  for(const mobile of [false,true]) {
    root.classList.toggle('touch',mobile);
    for(const language of ['ru','en']) {
      const select=dialog.querySelector('#sign-language');
      select.value=language;
      select.dispatchEvent(new Event('change'));
      check(dialog.scrollHeight<=dialog.clientHeight+1 && dialog.scrollWidth<=dialog.clientWidth+1,
        'Settings overflow '+language+' mobile='+mobile+' '+dialog.scrollHeight+'/'+dialog.clientHeight);
    }
  }
  const slide=(name,value)=>{
    const slider=dialog.querySelector('#'+name+'-volume');
    slider.value=String(value);
    slider.dispatchEvent(new Event('input'));
    check(slider.closest('label').querySelector('output').value===value+'%','Stale percentage');
  };
  const initial=audio.musicGain;
  slide('sound',0);
  check(audio.soundVolume===0 && audio.musicGain===initial && initial>0,'Effects mute changed music');
  slide('sound',64);
  slide('music',0);
  check(audio.soundVolume===.64 && audio.musicGain===0,'Music mute changed effects');
  audio.setMusicMode('attack');
  await new Promise(resolve=>setTimeout(resolve,300));
  check(audio.music.track.src.endsWith('action-music-1.mp3') && audio.musicGain===0,'Attack track mute');
  slide('music',37);
  const reduced=audio.musicGain;
  dialog.querySelector('[data-continue]').click();
  check(reduced>0 && audio.musicGain>reduced,'Menu ducking');
  const restored=new audio.constructor();
  check(restored.soundVolume===.64 && restored.musicVolume===.37,'Independent persistence');
  restored.dispose();
  localStorage.removeItem('kubotseh-music-volume');
  localStorage.removeItem('kubotseh-sound-volume');
  localStorage.setItem('kubotseh-volume','0');
  const legacy=new audio.constructor();
  check(legacy.soundVolume===0 && legacy.musicVolume===0,'Legacy mute');
  legacy.dispose();
  return {checks:{desktop:true,mobile:true,independent:true,ducking:true,persistence:true,legacy:true}};
}
