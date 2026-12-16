import type { HudText } from '../data/localization/hudTexts';
import { actionButton } from '../ui/mobile/ActionButton';

// Prices are samples for the HUD preview only.
const examples=[
  {name:'door',options:[{id:'openDoor'},{id:'fix',price:5}]},
  {name:'turret',status:'level',options:[{id:'refill'},{id:'upgrade',price:20}]},
  {name:'vending',status:'cola',options:[{id:'buy',price:15}]},
  {name:'bed',status:'ripe',options:[{id:'harvest'}]},
  {name:'generator',status:'broken',options:[{id:'fix',price:10}]},
  {name:'pickup',status:'ammoBox',options:[{id:'take'}]},
  {name:'pilot',status:'available',options:[{id:'enter'}]}
] as const;

export function previewActions(root:HTMLElement){
  const selector=document.createElement('div');
  selector.className='ut-target';
  selector.innerHTML=`
    <button data-label="previousObject" type="button"></button>
    <div aria-live="polite"><strong></strong><span></span></div>
    <button data-label="nextObject" type="button"></button>`;
  const group=document.createElement('div');
  group.className='ut-context';
  group.dataset.label='actions';
  group.setAttribute('role','group');
  root.append(selector,group);

  const name=selector.querySelector('strong')!;
  const status=selector.querySelector('span')!;
  let index=0;
  const render=(t:HudText)=>{
    const example=examples[index];
    name.textContent=t[example.name];
    status.textContent='status' in example?t[example.status]:'';
    group.replaceChildren();
    for(const option of example.options){
      group.append(actionButton(option.id,t,'price' in option?option.price:undefined));
    }
    selector.querySelectorAll('button').forEach((button,i)=>{
      button.onclick=()=>{
        index=(index+(i?1:-1)+examples.length)%examples.length;
        render(t);
      };
    });
  };
  return render;
}
