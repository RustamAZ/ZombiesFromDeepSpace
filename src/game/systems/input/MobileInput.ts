import { inputConfig } from './config';
import { GameInput,type InputCommand,type LookDelta } from './GameInput';
import { MobileControls } from '../../ui/mobile/MobileControls';

export class MobileInput extends GameInput {
  readonly controls:MobileControls;
  private readonly commands=new Set<InputCommand>();
  private readonly events=new AbortController();
  private lookPointer?:{id:number;x:number;y:number};
  private look:LookDelta={x:0,y:0};
  private primaryPresses=0;
  private enabled=false;
  moveX=0;
  moveZ=0;
  primaryAction=false;

  constructor(canvas:HTMLCanvasElement,root:HTMLElement){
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
    // Uncovered canvas remains available for looking around without using the held item.
    canvas.addEventListener('pointerdown',event=>{
      if(!this.enabled || event.pointerType!=='touch' || this.lookPointer)return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      this.lookPointer={id:event.pointerId,x:event.clientX,y:event.clientY};
    },options);
    canvas.addEventListener('pointermove',event=>{
      const pointer=this.lookPointer;
      if(pointer?.id!==event.pointerId)return;
      this.look.x+=event.clientX-pointer.x;
      this.look.y+=event.clientY-pointer.y;
      pointer.x=event.clientX;
      pointer.y=event.clientY;
    },options);
    const release=(event:PointerEvent)=>{
      if(event.pointerId===this.lookPointer?.id)this.lookPointer=undefined;
    };
    canvas.addEventListener('pointerup',release,options);
    canvas.addEventListener('pointercancel',release,options);
    canvas.addEventListener('lostpointercapture',release,options);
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
    this.lookPointer=undefined;
    this.moveX=this.moveZ=0;
    this.look={x:0,y:0};
    this.primaryAction=false;
    this.primaryPresses=0;
    this.commands.clear();
  }
  dispose(){this.reset();this.events.abort();this.controls.dispose();}
}
