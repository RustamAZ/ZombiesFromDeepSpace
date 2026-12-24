import { attacks, baseAttacks, type ScenarioId, scenarios, enemyKinds, type Pack } from '../../systems/contracts/config';

import { legacyAttacks } from '../../systems/contracts/legacy';
import { sandboxDefaults, sandboxLimits } from './editorConfig';
const storageKey='kubotseh-sandbox-waves-v2';
const legacyKey='kubotseh-sandbox-waves-v1';
export type Draft={packs:Pack[];seed:number;delay:number};
type Selection={scenario:ScenarioId;number:number;packIndex:number};

function preset(scenario:ScenarioId,number:number):Draft {
  return {packs:structuredClone([...scenarios[scenario].waves[number-1]]),seed:sandboxDefaults.seed,delay:sandboxDefaults.delaySeconds};
}

function key(scenario:ScenarioId,number:number){
  return scenario+'-'+number;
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
  selection:Selection={scenario:'kitchen',number:1,packIndex:0};
  sessionOnly=false;

  constructor(){
    let raw:string|null,legacy=false;
    try{
      raw=localStorage.getItem(storageKey);
      if(!raw){legacy=true;raw=localStorage.getItem(legacyKey);}
    }
    catch{this.sessionOnly=true;return;}
    if(!raw)return;
    try{
      const data=JSON.parse(raw);
      // Once a draft becomes the shipped preset, it no longer overrides that wave.
      const oldKeys=['wood-1','wood-2','wood-3','silver-1','silver-2','silver-3','gold-1','gold-2','gold-3','diamond-1'];
      attacks.forEach(({scenario})=>scenarios[scenario].waves.forEach((_,j)=>{
        const id=key(scenario,j+1);
        const old=legacyAttacks.findIndex(a=>a.scenario===scenario);
        const draft=data.drafts?.[legacy?oldKeys[old]+'-'+(j+1):id];
        if(readable(draft) && JSON.stringify(draft)!==JSON.stringify(preset(scenario,j+1)))this.drafts[id]=draft;
      }));
      const {number,packIndex}=data.selection;
      // Older versions saved the position of a rank button.
      const id=data.selection.scenario ?? (legacy?legacyAttacks:baseAttacks)[data.selection.danger-1]?.scenario;
      const selected=attacks.find(a=>a.scenario===id);
      if(selected && Number.isInteger(number) && scenarios[selected.scenario].waves[number-1]
        && Number.isInteger(packIndex) && packIndex>=0)this.selection={scenario:selected.scenario,number,packIndex};
    }catch{ /* Ignore corrupted editor state without touching campaign saves. */ }
  }

  load(scenario:ScenarioId,number:number){
    const draft=this.drafts[key(scenario,number)];
    return draft?structuredClone(draft):preset(scenario,number);
  }

  has(scenario:ScenarioId,number:number){return !!this.drafts[key(scenario,number)];}

  save({scenario,number,packIndex}:Selection,draft?:Draft){
    this.selection={scenario,number,packIndex};
    if(draft && readable(draft)){
      const id=key(scenario,number);
      if(JSON.stringify(draft)===JSON.stringify(preset(scenario,number)))delete this.drafts[id];
      else this.drafts[id]=structuredClone(draft);
    }
    try{
      localStorage.setItem(storageKey,JSON.stringify({selection:this.selection,drafts:this.drafts}));
      this.sessionOnly=false;
    }catch{this.sessionOnly=true;}
  }

  reset(scenario:ScenarioId,number:number){
    delete this.drafts[key(scenario,number)];
    this.save({scenario,number,packIndex:0});
  }
}
