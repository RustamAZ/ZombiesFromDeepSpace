import { icon } from '../components/gameIcons';
import type { HudText } from '../../data/localization/hudTexts';

const actions={
  navigate:['upgrade','cyan'],
  openDoor:['openDoor','cyan'],
  fix:['wrench','orange'],
  refill:['cartridge','cyan'],
  upgrade:['upgrade','gold'],
  buy:['cart','gold'],
  sell:['burger','gold'],
  harvest:['pumpkin','cyan'],
  take:['lift','cyan'],
  close:['openDoor','cyan'],
  install:['wrench','gold'],
  drop:['lift','orange'],
  use:['seat','cyan'],
  add:['lift','cyan'],
  unload:['vacuum','cyan'],
  launch:['upgrade','orange'],
  collect:['vacuum','cyan'],
  exit:['exit','orange'],
  enter:['seat','cyan']
} as const;


export type ActionId=keyof typeof actions;

export function actionButton(id:ActionId,t:HudText,cost?:number){
  const [art,tone]=actions[id];
  const button=document.createElement('button');
  button.type='button';
  button.dataset.tone=tone;
  const price=cost===undefined?'':'<b>'+icon('coin')+cost+'</b>';
  button.innerHTML='<i>'+icon(art)+price+'</i><span>'+t[id]+'</span>';
  return button;
}
