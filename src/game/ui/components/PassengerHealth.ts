import { astronautHead, snailSkin } from '../../entities/delivery/passengerAppearance';
import type { Delivery, ManifestItem } from '../../systems/quests/QuestSystem';
import { questConfig } from '../../systems/quests/config';
import { healthBar } from './GameControls';

export function passengerHealth(){
  const {element,set}=healthBar('passenger','passenger',0,1);
  const portrait=element.querySelector('span')!;
  let passenger:ManifestItem|undefined;
  element.hidden=true;

  function update(job?:Delivery){
    if(!job || job.phase==='offer' || (job.kind!=='passenger' && job.kind!=='alien') || !job.items[0]){
      if(passenger){
        element.hidden=true;
        passenger=undefined;
      }
      return;
    }
    // A companion's incubator has its own health in the second manifest slot.
    const item=job.items[0];
    if(item!==passenger){
      passenger=item;
      portrait.innerHTML=`<svg viewBox="0 0 24 20" aria-hidden="true">${face(item)}</svg>`;
      element.hidden=false;
    }
    set(Math.ceil(item.hp),questConfig.variants[job.kind].hp);
  }
  return {element,update};
}

function eye(x:number,y:number,size=5){
  return `<g transform="translate(${x} ${y})">
    <rect width="${size}" height="${size}" rx=".65" fill="#fff5df"/>
    <rect x="${size-3}" y="1.5" width="2" height="2.5" fill="#302032"/>
  </g>`;
}

function face({passengerStyle,appearanceSeed=0}:ManifestItem){
  const smile='<path fill="#392135" d="M9 14h6l-1 3h-4z"/><path fill="#ff7982" d="M11 16h3v1h-3z"/>';
  if(passengerStyle==='lime'){
    return `<path fill="#a3c632" d="M0 7l4 2h16l4-2-2 7h-3v3h-3v2H8v-2H5v-3H2z"/>
      <path fill="#dcf648" d="M3 13V5h3V2h12v3h3v8h-4v4H7v-4z"/>
      ${eye(3.5,7)}${eye(9.5,6)}${eye(15.5,7)}${smile}`;
  }
  if(passengerStyle==='purple'){
    return `<path fill="#a64dd0" d="M5 10V4h3V1h3V0h3v2h3v2h2v6l4-3-2 7h-3v3h-2v2H8v-2H6v-3H3L1 7z"/>
      <path fill="#d586ff" d="M6 4h12v10h-2v4H8v-4H6z"/>
      ${eye(6.5,3)}${eye(12.5,3)}${eye(6.5,9)}${eye(12.5,9)}${smile}`;
  }
  if(passengerStyle==='snail'){
    const {body,shadow,light}=snailSkin(appearanceSeed);
    return `<path fill="${shadow}" d="M2 19V9h3V6h1L4 2h3l2 4h6l2-4h3l-2 4h1v3h3v10z"/>
      <path fill="${body}" d="M4 19V9h2V6h12v3h2v10z"/>
      <path fill="${light}" d="M6 6h12v2H6z"/>
      <path fill="#ffcd27" d="M2 0h6v4H2zm14 0h6v4h-6z"/>
      ${eye(5,8,6)}${eye(13,8,6)}${smile}`;
  }
  const {hair,shade,skin,style,helmet}=astronautHead(appearanceSeed);
  return `${helmet?'<rect x="1" width="22" height="20" rx="8" fill="#cef5ff"/>':''}
    <path fill="${shade}" d="M2 8h2V4h3V2h11v2h2v4h2v8h-3v2H5v-2H2z"/>
    <path fill="${skin}" d="M5 7h14v10h-3v2H8v-2H5z"/>
    <path fill="${hair}" d="M3 7V5h3V3h3V1h8v2h2v2h2v3h-8V6H9v2H6v3H3z"/>
    ${style==='ponytail'?'<path fill="#853f41" d="M0 3h2V1h5v5H0z"/><path fill="#ffaf23" d="M4 4h3v2H4z"/>':
      '<path stroke="#ff9d27" stroke-width="1.5" fill="#79424a" d="M6 2h5v3H6zm7 0h5v3h-5z"/>'}
    ${style==='star'?'<path fill="#ffe43e" d="M4 3l1 2 3 1-2 1v3L4 8l-2 2V7L0 6l3-1z"/>':''}
    <path fill="#392135" d="M4 8h16v6H4z"/>
    ${eye(5.5,8.5)}${eye(13.5,8.5)}${smile}`;
}
