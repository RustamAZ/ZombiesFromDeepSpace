import { mobileControlsConfig } from './config';
import { icon } from '../components/gameIcons';

interface StickEvents {
  start?():void;
  move(x:number,y:number,dx:number,dy:number):void;
  end():void;
}

export function thumbstick(label:'moveStick'|'fireStick',signal:AbortSignal,events?:StickEvents){
  const floating=label==='fireStick';
  const pad=document.createElement('div');
  pad.className='ut-stick';
  pad.dataset.label=label;
  pad.setAttribute('role','img');
  pad.innerHTML=`<svg viewBox="0 0 100 100" aria-hidden="true">
    <path fill="currentColor" d="M43 13 50 7 57 13Z M43 87 50 93 57 87Z M13 43 7 50 13 57Z M87 43 93 50 87 57Z"/>
  </svg><i>${floating?icon('cartridge'):''}</i>`;
  const knob=pad.querySelector('i')!;
  const surface=floating?document.createElement('div'):pad;
  if(floating){
    surface.className='ut-fire-zone';
    surface.append(pad);
  }
  let pointer:number|undefined;
  let homeX=0, homeY=0, centerX=0, centerY=0, radius=0, hudScale=1;
  let lastX=0,lastY=0;
  const move=(event:PointerEvent)=>{
    if(event.pointerId!==pointer||!hudScale)return;
    const x=event.clientX-centerX;
    const y=event.clientY-centerY;
    const scale=radius/Math.max(radius,Math.hypot(x,y));
    events?.move(x*scale/radius,y*scale/radius,event.clientX-lastX,event.clientY-lastY);
    lastX=event.clientX;
    lastY=event.clientY;
    if(floating){
      // When dragged past the rim, keep the knob under the finger.
      centerX=event.clientX-x*scale;
      centerY=event.clientY-y*scale;
      pad.style.transform=`translate(${(centerX-homeX)/hudScale}px,${(centerY-homeY)/hudScale}px)`;
    }
    knob.style.transform=`translate(${x*scale/hudScale}px,${y*scale/hudScale}px)`;
  };
  surface.onpointerdown=event=>{
    if(pointer!==undefined||event.button!==0)return;
    event.preventDefault();
    surface.setPointerCapture(event.pointerId);
    pointer=event.pointerId;
    const box=pad.getBoundingClientRect();
    hudScale=box.width ? box.width/pad.offsetWidth : 0;
    // The claw machine uses its own in-world button as the touch target.
    if(!box.width){events?.start?.();return;}
    homeX=box.left+box.width/2;
    homeY=box.top+box.height/2;
    centerX=floating?event.clientX:homeX;
    centerY=floating?event.clientY:homeY;
    radius=box.width*mobileControlsConfig.stickTravelFraction;
    pad.classList.add('active');
    lastX=event.clientX;
    lastY=event.clientY;
    events?.start?.();
    move(event);
  };
  surface.onpointermove=move;
  const reset=()=>{
    if(pointer===undefined)return;
    const id=pointer;
    pointer=undefined;
    if(surface.hasPointerCapture(id))surface.releasePointerCapture(id);
    events?.end();
    pad.classList.remove('active');
    pad.style.transform='';
    knob.style.transform='';
  };
  surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=event=>{
    if(event.pointerId===pointer)reset();
  };
  window.addEventListener('resize',reset,{signal});
  signal.addEventListener('abort',reset,{once:true});
  return {surface,reset};
}
