import { Vector3 } from '@babylonjs/core';
import type { AirlockDoor } from './AirlockDoor';
import { trashAirlockConfig } from './config';
import { TrashAirlockVisual } from './TrashAirlockVisual';

type AirlockPhase='idle'|'delay'|'opening'|'ejecting'|'closing';

export class TrashAirlock {
  private phase:AirlockPhase='idle';
  private phaseTime=0;
  private cargo=0;
  constructor(readonly innerDoor:AirlockDoor,readonly visual:TrashAirlockVisual,
    readonly config=trashAirlockConfig) {}

  get buttonPosition():Vector3 { return this.visual.buttonPosition; }
  get chamberTarget():Vector3 { return this.visual.chamberTarget; }
  get canLoad():boolean { return this.phase==='idle' && this.innerDoor.state==='open'; }
  allowEmptyLaunch=false;
  get storedCargo(){return this.phase==='idle'?this.cargo:0;}
  restoreCargo(amount:number){this.cargo=amount;this.visual.setCargo(amount);this.refreshButton();}
  get ready():boolean { return this.phase==='idle' && (this.allowEmptyLaunch || this.cargo>0) && this.innerDoor.state==='closed'; }
  blocksPlacement(point:Readonly<Vector3>):boolean { return this.visual.containsChamber(point); }

  load(amount:number):boolean {
    if(amount<=0 || !this.canLoad) return false;
    this.cargo+=amount; this.visual.setCargo(this.cargo); this.refreshButton(); return true;
  }
  launch():boolean {
    if(!this.ready) return false;
    this.visual.press();
    this.innerDoor.setLocked(true); this.phase='delay'; this.phaseTime=this.config.launchDelaySeconds;
    this.refreshButton(); return true;
  }
  update(dt:number,occupied:(point:Vector3)=>boolean):void {
    this.innerDoor.update(dt,occupied);
    this.visual.update(dt); this.refreshButton();
    if(this.phase==='idle') return;
    this.phaseTime-=dt;
    if(this.phase==='opening')
      this.visual.setOuterProgress(1-Math.max(0,this.phaseTime)/this.config.outerDoorSeconds);
    else if(this.phase==='closing')
      this.visual.setOuterProgress(Math.max(0,this.phaseTime)/this.config.outerDoorSeconds);
    if(this.phaseTime>0) return;
    if(this.phase==='delay') {
      this.phase='opening'; this.phaseTime=this.config.outerDoorSeconds;
    } else if(this.phase==='opening') {
      this.visual.setOuterProgress(1); this.visual.beginEject(); this.cargo=0;
      this.phase='ejecting'; this.phaseTime=this.config.ejectSeconds;
    } else if(this.phase==='ejecting') {
      this.visual.clearCargo(); this.phase='closing'; this.phaseTime=this.config.outerDoorSeconds;
    } else {
      this.visual.setOuterProgress(0); this.phase='idle'; this.innerDoor.setLocked(false); this.refreshButton();
    }
  }
  dispose():void { this.innerDoor.dispose(); this.visual.dispose(); }
  private refreshButton():void { this.visual.setReady(this.ready); }
}
