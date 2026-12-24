import type { InteractionActions } from '../../systems/interaction/InteractionActions';
import type { InputCommand } from '../../systems/input/GameInput';
import { hudTexts } from '../../data/localization/hudTexts';
import { languageSettings } from '../../data/settings/LanguageSettings';
import { thumbstick } from './Thumbstick';
import { actionButton,type ActionId } from './ActionButton';

export interface MobileActions {
  action:InteractionActions;
  coins:number;
  available:number;
  mounted:boolean;
  repairPrice?:number;
}

interface Handlers {
  move(x:number,y:number):void;
  look(dx:number,dy:number):void;
  fire(pressed:boolean):void;
  command(id:InputCommand):void;
}

const interactions:Record<NonNullable<InteractionActions['e']>,ActionId>={
  open:'openDoor',close:'close',cleanup:'collect',take:'take',launch:'launch',unload:'unload',
  buy:'buy',buyWall:'buy',buyAmmo:'buy',takeWall:'take',takeAmmo:'take',takePrize:'take',drink:'buy',
  harvest:'harvest',replant:'fix',ingredient:'add',sellBurger:'sell',station:'use',navigate:'navigate'
};

export class MobileControls {
  private readonly events=new AbortController();
  private readonly move:ReturnType<typeof thumbstick>;
  private readonly fire:ReturnType<typeof thumbstick>;
  private readonly actions=document.createElement('div');
  private t=hudTexts.ru;
  private signature='';
  private mounted=false;

  constructor(private readonly root:HTMLElement,private readonly handlers:Handlers){
    this.move=thumbstick('moveStick',this.events.signal,{
      move:(x,y)=>handlers.move(x,y),end:()=>handlers.move(0,0)
    });
    this.fire=thumbstick('fireStick',this.events.signal,{
      start:()=>handlers.fire(true),
      end:released=>{
        handlers.fire(false);
        if(released)handlers.command('primaryRelease');
      },
      move:(_x,_y,dx,dy)=>handlers.look(dx,dy)
    });
    this.actions.className='ut-context';
    this.actions.dataset.label='actions';
    this.actions.setAttribute('role','group');
    root.prepend(this.move.surface,this.fire.surface);
    root.append(this.actions);
    const unsubscribe=languageSettings.subscribe(code=>{this.t=hudTexts[code];this.signature='';});
    this.events.signal.addEventListener('abort',unsubscribe);
    this.setVisible(false);
  }

  setActions({action:a,coins,available,mounted,repairPrice}:MobileActions){
    if(this.mounted!==mounted){
      this.reset();
      this.mounted=mounted;
    }
    const signature=[a.e,a.shopBlock,!!a.notice,a.buyCost,a.q,a.cost,a.r,a.upgradeCost,coins,available,mounted,repairPrice].join('|');
    if(signature===this.signature)return;
    this.signature=signature;
    this.actions.replaceChildren();
    const add=(id:ActionId,command:InputCommand,cost?:number,budget=available)=>{
      const button=actionButton(id,this.t,cost);
      button.dataset.command=command;
      button.disabled=cost!==undefined && cost>budget;
      button.onpointerdown=event=>{
        if(event.button!==0 || button.disabled)return;
        event.preventDefault();
        this.handlers.command(command);
      };
      this.actions.append(button);
    };
    if(mounted){add('exit','interact');return;}
    if(a.e && !a.shopBlock && !a.notice)add(interactions[a.e],'interact',a.buyCost);
    if(repairPrice!==undefined)add('fix','repair',repairPrice||undefined);
    if(a.q)add(a.q==='ammo'?'refill':'install','purchase',a.cost,coins);
    if(a.r)add(a.r==='drop'?'drop':'upgrade','alternate',a.upgradeCost);
  }

  get looking(){return this.fire.looking;}
  setTouchMode(touch:boolean){this.root.classList.toggle('touch',touch);}

  setVisible(visible:boolean){
    this.move.surface.hidden=this.fire.surface.hidden=this.actions.hidden=!visible;
    if(!visible){this.signature='';this.actions.replaceChildren();}
  }
  reset(){this.move.reset();this.fire.reset();}
  dispose(){
    this.events.abort();
    this.move.surface.remove();
    this.fire.surface.remove();
    this.actions.remove();
  }
}
