import { FirstPersonGame } from '../../scenes/workshop/FirstPersonGame';
import { GameAudio } from '../../systems/audio/GameAudio';
import { CombatRecording } from './combat';
import { Journal, type Attempt, type Meta } from './journal';
import { createPreset, makePlan, type Tempo } from './preset';
import { Panel, row } from './panel';

declare const __BALANCE_MANIFEST__:Pick<Meta,'buildVersion'|'paramsSchemaVersion'|'paramsSha256'>;
declare global {
  interface Window {
    balanceA1?:{
      exportAttempt(id?:string):Attempt|undefined;
      summary():ReturnType<typeof row>[];
      abort():void;
    };
  }
}

const uid=()=>crypto.getRandomValues(new Uint32Array(4)).join('-');
const lastKey='kubotseh-a1-interrupted-v1';

export function openStand(){
  const params=new URLSearchParams(location.search);
  const source=params.get('source')==='replay'?'replay':'human';
  const enabled=params.get('record')!=='0';
  const panel=new Panel();
  const audio=new GameAudio();
  const workshop=document.querySelector<HTMLElement>('#workshop')!;
  const play=document.querySelector<HTMLButtonElement>('#play-button')!;
  const canvas=document.querySelector<HTMLCanvasElement>('#game-canvas')!;
  const listeners=new AbortController();
  const opts={signal:listeners.signal};
  document.querySelector<HTMLElement>('#main-menu')!.hidden=true;
  document.title='Кубоцех · A1';
  play.textContent='Начать бой';
  const history:Attempt[]=[];
  const baselines=new Map<string,{contractStart?:string;combatStart?:string}>();
  const runId=uid();
  let presetId='base',touch=false,leaving=false;
  let game:FirstPersonGame|undefined;
  let recording:CombatRecording|undefined;
  try{
    const previous=sessionStorage.getItem(lastKey);
    if(previous)history.push(JSON.parse(previous));
    sessionStorage.removeItem(lastKey);
  }catch{/* Storage is optional. */}
  function menu(){panel.menu(history,start,enabled,presetId);}
  function release(){
    game?.dispose();
    game=undefined;
    recording=undefined;
    if(document.pointerLockElement===canvas)document.exitPointerLock();
    document.body.classList.remove('playing','touch-playing','settings-open');
    workshop.hidden=true;
  }
  function finish(data:Attempt){
    history.push(data);
    if(history.length>12)history.shift();
    if(leaving){
      try{sessionStorage.setItem(lastKey,JSON.stringify(data));}catch{/* No access to storage. */}
      return;
    }
    // Never dispose midway through a simulation step or a campaign dialog handler.
    queueMicrotask(()=>{
      release();
      if(source==='human' && ['won','lost','escaped'].includes(data.result.outcome)){
        panel.ask(f=>{data.feedback=f;menu();});
      }else menu();
    });
  }
  function abort(){
    if(!game)return;
    if(recording)recording.finish('aborted','manual');
    else {release();menu();}
  }
  async function start(scenario:Tempo,preset:string){
    presetId=preset;
    const test=createPreset(scenario);
    panel.message('Загружаем реакторную…');
    audio.unlock();
    workshop.hidden=false;
    try{
      game=await FirstPersonGame.create(canvas,audio,test.level,test.profile,abort,abort,()=>{});
      if(leaving){release();return;}
      game.start((world,player,session)=>{
        const waves=session.fly(test.target);
        if(!waves)throw Error('Contract did not start');
        if(!enabled)return;
        const {target,attack,pattern}=test;
        const meta:Meta={...__BALANCE_MANIFEST__,telemetryVersion:1,runId,attemptId:uid(),presetId,
          mode:'A1',source,system:test.campaign.travel.system.name,planet:target.name,scenario,pattern,
          danger:Number(attack.danger),type:attack.type,planetRole:target.role!,planetSeed:target.seed,
          offer:target.reward,overrides:{sector:'twoNodes',offer:target.reward,reactorSlot:3,dropPercent:target.dropPercent},
          rng:{contractSeed:target.seed,mathRandom:null}};
        if(!baselines.has(preset))baselines.set(preset,{});
        const journal=new Journal(meta,makePlan(scenario,waves),world.runProfile.coins);
        recording=new CombatRecording(world,player,journal,baselines.get(preset)!,finish);
        recording.start();
      });
      panel.hide();
    }catch(error){
      console.error(error);
      if(recording)recording.finish('error','setup');
      else {release();menu();alert('Ошибка запуска A1. '+String(error));}
    }
  }
  play.onpointerdown=e=>{touch=e.pointerType==='touch';};
  play.onclick=()=>{void game?.play(touch).catch(()=>{play.textContent='Продолжить';});};
  canvas.oncontextmenu=e=>e.preventDefault();
  window.balanceA1={
    exportAttempt:id=>structuredClone(id?history.find(r=>r.meta.attemptId===id):history.at(-1)),
    summary:()=>history.map(row),abort
  };
  window.addEventListener('keydown',e=>{if(e.code==='F7'){e.preventDefault();abort();}},opts);
  window.addEventListener('error',()=>recording?.finish('error','runtime'),opts);
  window.addEventListener('pagehide',()=>{
    leaving=true;
    recording?.finish('aborted','pagehide');
  },opts);
  window.addEventListener('pageshow',e=>{if(e.persisted){leaving=false;release();menu();}},opts);
  import.meta.hot?.dispose(()=>{
    leaving=true;
    recording?.finish('aborted','reload');
    release();panel.dispose();audio.dispose();listeners.abort();
    delete window.balanceA1;
  });
  menu();
}
