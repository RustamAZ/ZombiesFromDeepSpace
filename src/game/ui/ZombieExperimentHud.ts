import { Engine, Scene } from '@babylonjs/core';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import type { ZombiePopulation } from '../scenes/workshop/ZombiePopulation';
import {
  zombieVisualModeLabels, zombieVisualModes, type ZombieVisualMode
} from '../entities/enemies/variants/voxelZombie/view/ZombieVisualMode';

export class ZombieExperimentHud {
  private readonly root=document.createElement('section');
  private readonly mode=document.createElement('strong');
  private readonly destruction=document.createElement('span');
  private readonly metrics=document.createElement('span');
  private readonly instrumentation:SceneInstrumentation;
  private modeValue:ZombieVisualMode;
  private destructionEnabled:boolean;
  private elapsed=0;

  constructor(private readonly engine:Engine,private readonly scene:Scene,private readonly zombies: Pick<ZombiePopulation, 'setZombieVisualMode' | 'setZombieDestructionEnabled'>,
    private readonly counts: {readonly livingEnemyCount: number},
    initialMode:ZombieVisualMode,destructionEnabled:boolean) {
    this.modeValue=initialMode;
    this.destructionEnabled=destructionEnabled;
    this.root.className='zombie-experiment-hud';
    const heading=document.createElement('b');
    heading.textContent='ZOMBIE TEST · F8 / F9';
    this.root.append(heading,this.mode,this.destruction,this.metrics);
    document.querySelector('#workshop')!.append(this.root);
    this.instrumentation=new SceneInstrumentation(scene);
    window.addEventListener('keydown',this.onKeyDown);
    this.syncLabels();
  }

  update(dt:number):void {
    this.elapsed+=dt;
    if(this.elapsed<0.25)return;
    this.elapsed=0;
    this.metrics.textContent=[
      `FPS ${this.engine.getFps().toFixed(0)}`,
      `${this.engine.getDeltaTime().toFixed(1)} ms`,
      `draw ${this.instrumentation.drawCallsCounter.current}`,
      `active ${this.scene.getActiveMeshes().length}`,
      `meshes ${this.scene.meshes.length}`,
      `alive ${this.counts.livingEnemyCount}`
    ].join(' · ');
  }

  dispose():void {
    window.removeEventListener('keydown',this.onKeyDown);
    this.instrumentation.dispose();
    this.root.remove();
  }

  private readonly onKeyDown=(event:KeyboardEvent):void=> {
    if(event.repeat)return;
    if(event.code==='F8') {
      event.preventDefault();
      const index=(zombieVisualModes.indexOf(this.modeValue)+1)%zombieVisualModes.length;
      this.modeValue=zombieVisualModes[index];
      this.zombies.setZombieVisualMode(this.modeValue);
      this.syncLabels();
    } else if(event.code==='F9') {
      event.preventDefault();
      this.destructionEnabled=!this.destructionEnabled;
      this.zombies.setZombieDestructionEnabled(this.destructionEnabled);
      this.syncLabels();
    }
  };

  private syncLabels():void {
    this.mode.textContent=`Модель: ${zombieVisualModeLabels[this.modeValue]}`;
    this.destruction.textContent=`Разрушение: ${this.destructionEnabled?'вкл':'выкл'}`;
  }
}
