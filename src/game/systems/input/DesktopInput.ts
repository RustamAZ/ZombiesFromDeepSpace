import { GameInput,type InputCommand,type LookDelta } from './GameInput';

export class DesktopInput extends GameInput {
  private readonly keys=new Set<string>();
  private readonly commands=new Set<InputCommand>();
  private look:LookDelta={x:0,y:0};
  private primaryActionValue=false;
  private primaryPresses=0;
  private enabled=false;
  private readonly events=new AbortController();
  constructor(canvas:HTMLCanvasElement) {
    super();
    const options={signal:this.events.signal};
    window.addEventListener('keydown',event=>{
      if (!this.enabled) return;
      if (event.code==='Space' && !event.repeat) { event.preventDefault(); this.commands.add('confirm'); }
      else if (event.code==='KeyE' && !event.repeat) this.commands.add('interact');
      else if (event.code==='KeyQ' && !event.repeat) this.commands.add('purchase');
      else if (event.code==='KeyR' && !event.repeat) this.commands.add('alternate');
      else if (event.code==='Digit1' && !event.repeat) this.commands.add('selectPrimary');
      else if (event.code==='Digit2' && !event.repeat) this.commands.add('selectMaintenance');
      else if (event.code==='Digit3' && !event.repeat) this.commands.add('selectCleanup');
      else if (event.code==='Digit4' && !event.repeat) this.commands.add('selectThrowable');
      else if (event.code==='Digit5' && !event.repeat) this.commands.add('selectConsumable');
      else this.keys.add(event.code);
      if (event.code.startsWith('Arrow') || ['KeyE','KeyQ','KeyR','Digit1','Digit2','Digit3','Digit4','Digit5'].includes(event.code)) event.preventDefault();
    },options);
    window.addEventListener('keyup',event=>this.keys.delete(event.code),options);
    document.addEventListener('mousemove',event=>{
      if (!this.enabled || document.pointerLockElement!==canvas) return;
      if (!Number.isFinite(event.movementX) || !Number.isFinite(event.movementY)) return;
      this.look.x+=event.movementX; this.look.y+=event.movementY;
    },options);
    canvas.addEventListener('mousedown',event=>{
      if (this.enabled && event.button===0) {
        if(!this.primaryActionValue)this.primaryPresses++;
        this.primaryActionValue=true;
      }
    },options);
    window.addEventListener('mouseup',event=>{
      if(event.button!==0 || !this.primaryActionValue)return;
      this.primaryActionValue=false;
      this.commands.add('primaryRelease');
    },options);
  }
  get moveX():number { return Number(this.down('KeyD','ArrowRight'))-Number(this.down('KeyA','ArrowLeft')); }
  get moveZ():number { return Number(this.down('KeyW','ArrowUp'))-Number(this.down('KeyS','ArrowDown')); }
  get primaryAction():boolean { return this.primaryActionValue; }
  consumePrimaryPresses():number { const presses=this.primaryPresses; this.primaryPresses=0; return presses; }
  setEnabled(enabled:boolean):void { this.enabled=enabled; if (!enabled) this.reset(); }
  consumeLook():LookDelta { const value=this.look; this.look={x:0,y:0}; return value; }
  consume(command:InputCommand):boolean { const found=this.commands.delete(command); return found; }
  reset():void { this.keys.clear(); this.commands.clear(); this.look={x:0,y:0}; this.primaryActionValue=false; this.primaryPresses=0; }
  dispose():void { this.reset(); this.events.abort(); }
  private down(a:string,b:string):boolean { return this.keys.has(a)||this.keys.has(b); }
}
