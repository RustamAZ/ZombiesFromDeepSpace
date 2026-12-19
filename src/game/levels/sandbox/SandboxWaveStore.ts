import { contractConfig, enemyKinds, type Pack } from '../../systems/contracts/config';

export const sandboxLimits={enemies:80,minInterval:.1,maxInterval:5,maxDelay:30};
const storageKey='kubotseh-sandbox-waves-v1';
type Draft={packs:Pack[];seed:number;delay:number};
type Selection={danger:number;number:number;packIndex:number};

function preset(danger:number,number:number):Draft {
  return {packs:structuredClone([...contractConfig.ranks[danger-1].waves[number-1]]),seed:42,delay:3};
}

function key(danger:number,number:number){
  const rank=contractConfig.ranks[danger-1];
  return [rank.league,rank.skulls,number].join('-');
}

// Keep incomplete compositions editable, but never replace a saved value with an empty numeric input.
function readable(d:Draft){
  return Number.isFinite(d?.seed) && Number.isFinite(d.delay) &&
    Array.isArray(d.packs) && d.packs.length>0 && d.packs.length<=sandboxLimits.enemies &&
    d.packs.every(p=>Number.isFinite(p?.intervalSeconds) && Number.isFinite(p.pauseAfterSeconds) &&
      (p.bossKind===undefined || enemyKinds.includes(p.bossKind)) &&
      Number.isFinite(p.roster?.bosses) && enemyKinds.every(kind=>Number.isFinite(p.roster[kind])));
}

export class SandboxWaveStore {
  private drafts:Record<string,Draft>={};
  selection:Selection={danger:2,number:1,packIndex:0};
  sessionOnly=false;

  constructor(){
    let raw:string|null;
    try{raw=localStorage.getItem(storageKey);}
    catch{this.sessionOnly=true;return;}
    if(!raw)return;
    try{
      const data=JSON.parse(raw);
      // Once a draft becomes the shipped preset, it no longer overrides that wave.
      contractConfig.ranks.forEach((rank,i)=>rank.waves.forEach((_,j)=>{
        const id=key(i+1,j+1), draft=data.drafts?.[id];
        if(readable(draft) && JSON.stringify(draft)!==JSON.stringify(preset(i+1,j+1)))this.drafts[id]=draft;
      }));
      const {danger,number,packIndex}=data.selection;
      if(Number.isInteger(danger) && Number.isInteger(number) && contractConfig.ranks[danger-1]?.waves[number-1]
        && Number.isInteger(packIndex) && packIndex>=0)this.selection={danger,number,packIndex};
    }catch{ /* Ignore corrupted editor state without touching campaign saves. */ }
  }

  load(danger:number,number:number){
    const draft=this.drafts[key(danger,number)];
    return draft?structuredClone(draft):preset(danger,number);
  }

  has(danger:number,number:number){return !!this.drafts[key(danger,number)];}

  save({danger,number,packIndex}:Selection,draft?:Draft){
    this.selection={danger,number,packIndex};
    if(draft && readable(draft)){
      const id=key(danger,number);
      if(JSON.stringify(draft)===JSON.stringify(preset(danger,number)))delete this.drafts[id];
      else this.drafts[id]=structuredClone(draft);
    }
    try{
      localStorage.setItem(storageKey,JSON.stringify({selection:this.selection,drafts:this.drafts}));
      this.sessionOnly=false;
    }catch{this.sessionOnly=true;}
  }

  reset(danger:number,number:number){
    delete this.drafts[key(danger,number)];
    this.save({danger,number,packIndex:0});
  }
}
