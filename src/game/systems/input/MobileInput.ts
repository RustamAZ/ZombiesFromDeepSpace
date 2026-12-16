import { inputConfig } from './config';
import { GameInput,type InputCommand,type LookDelta } from './GameInput';
import { MobileControls } from '../../ui/mobile/MobileControls';

export class MobileInput extends GameInput {
  readonly controls:MobileControls;
  private readonly commands=new Set<InputCommand>();
  private readonly events=new AbortController();
  private look:LookDelta={x:0,y:0};
  private primaryPresses=0;
  private enabled=false;
  moveX=0;
  moveZ=0;
  primaryAction=false;

  constructor(root:HTMLElement){
    super();
    this.controls=new MobileControls(root,{
      move:(x,y)=>{
        const length=Math.hypot(x,y),dead=inputConfig.joystickDeadZone;
        const scale=length>dead?(length-dead)/((1-dead)*length):0;
        this.moveX=x*scale;
        this.moveZ=-y*scale;
      },
      look:(dx,dy)=>{this.look.x+=dx;this.look.y+=dy;},
      fire:pressed=>{
        this.primaryAction=pressed;
        if(pressed)this.primaryPresses++;
      },
      command:id=>{if(this.enabled)this.commands.add(id);}
    });
    const options={signal:this.events.signal};
    window.addEventListener('blur',()=>this.reset(),options);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.reset();},options);
    window.addEventListener('resize',()=>this.reset(),options);
  }

  consumePrimaryPresses(){const value=this.primaryPresses;this.primaryPresses=0;return value;}
  setEnabled(enabled:boolean){
    this.enabled=enabled;
    this.controls.setVisible(enabled);
    if(!enabled)this.reset();
  }
  consumeLook(){const value=this.look;this.look={x:0,y:0};return value;}
  consume(command:InputCommand){return this.commands.delete(command);}
  reset(){
    this.controls.reset();
    this.moveX=this.moveZ=0;
    this.look={x:0,y:0};
    this.primaryAction=false;
    this.primaryPresses=0;
    this.commands.clear();
  }
  dispose(){this.reset();this.events.abort();this.controls.dispose();}
}
