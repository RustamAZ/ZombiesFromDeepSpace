import { voxelModel } from '../../PassengerVisual';

const skins=[
  {body:'#eb4149',shadow:'#b72846',light:'#ff7862',spot:'#922655'},
  {body:'#288de8',shadow:'#2a52b8',light:'#55d0ff',spot:'#5739aa'},
  {body:'#b2d62f',shadow:'#7aad21',light:'#e0f847',spot:'#ab449a'}
];
const purple='#823783',plum='#482152',pink='#b24c9b',ivory='#ffe4c1';
const gold='#ffa019',lamp='#fff752',cyan='#50fff9',ink='#381d34';
export const footParts=['tail','heel','back','mid','front','toe','tip'] as const;
export type SnailPart=typeof footParts[number]|'face'|'eyes'|'tongue'|'shell'|'left'|'right';

export function snailModel(seed:number){
  const model=voxelModel<SnailPart>();
  const {box}=model;
  const {body,shadow,light,spot}=skins[(seed>>>0)%skins.length];
  // Overlapping sections lift in sequence while the neighbouring pads stay planted.
  const widths=[10,14,16,17,18,17.4,14], heights=[2.6,4.2,5.3,6.1,6.5,5.4,3.2];
  footParts.forEach((part,i)=>{
    const pad=box(part),w=widths[i],h=heights[i];
    pad(shadow,0,.74+i*.013,0,w,1.48+i*.026,5.4);
    pad(body,0,h*.5+.52,0,w-.5,h-1,5.14);
    pad(body,0,h-.3,0,w-2.2,1.81,4.88);
    if(part==='tail'){
      pad(shadow,0,.65,-2.63,7.44,1.3,4.93);
      pad(body,0,1.62,-2.74,7.21,1.35,4.2);
      pad(light,0,2.38,-3.04,4.11,.58,2.73);
    }else if(part==='tip'){
      for(const s of [-1,1]){
        pad(shadow,s*3.59,.77,1.75,5.92,1.54,4.19);
        pad(body,s*3.59,2.24,1.67,5.7,1.95,4.09);
        pad(light,s*3.59,3.49,1.7,3.71,1.25,3.4,0,.23);
      }
    }else if(i===1||i===4||i===5){
      for(const s of [-1,1])pad(spot,s*(w*.5-.35),h*.62,0,.84,1.6,1.74,s*.23);
    }
  });
  const face=box('face'),eyes=box('eyes'),mouth='#531f2e';
  face(body,0,-1.7,-.6,14.4,11.8,11.8);
  face(body,0,2.4,0,14.35,7.36,9.3);
  face(body,0,5.92,-.1,11.72,1.9,8.1);
  face(light,0,6.85,-.35,8.8,.56,6);
  face(body,0,-2.36,.1,16.3,4.52,8.48);
  face(body,0,-4.75,.71,16.82,3.72,9.3);
  for(const s of [-1,1]){
    face(body,s*6.04,-3.35,5,3.47,6.65,2.3,-s*.13);
    face(spot,s*7.13,-3.7,6.16,1.42,1.73,.54,-s*.13);
    face(spot,s*7.38,1.3,2.18,.81,2,2);
    face(spot,s*8.01,-1.9,.26,.88,1.18,1.56);
    face(shadow,s*3.79,1.86,5.31,6.93,6.43,1.21,-s*.069);
    face(ink,s*3.79,1.86,5.82,6.38,5.98,1.38,-s*.069);
    eyes(ivory,s*3.79,.16,.71,5.84,5.37,1.3,-s*.069);
    eyes('#fff2d6',s*3.79,.25,1.22,5.39,4.92,.47,-s*.069);
    eyes(ink,s*3.37,.09,1.52,1.92,2.31,.45);
    eyes('#ffffff',s*3.37+.39,.81,1.8,.58,.58,.13);
    const stalk=box(s<0?'left':'right');
    stalk(body,0,2,0,1.74,5.26,1.78);
    stalk(body,s*.74,4.72,0,1.71,2.73,1.74,-s*.49);
    stalk(shadow,s*1.35,5.94,0,2.6,1.2,2.43);
    stalk(purple,s*1.57,7.18,-.34,4.26,3.78,3.52);
    stalk(gold,s*1.57,7.18,.53,4.45,3.88,2.48);
    stalk(lamp,s*1.57,7.18,1.87,2.52,2.15,.42);
    stalk(lamp,s*3.83,7.18,.51,.22,1.52,1.38);
  }
  face(mouth,0,-2.36,5.52,7.6,1.6,.89);
  face(mouth,0,-3.58,5.48,6.46,1.87,.93);
  face(mouth,0,-4.72,5.48,5.4,.9,.89);
  const tongue=box('tongue');
  tongue('#dd4141',0,-.8,1.14,3.52,1.32,3.2,0,.47);
  tongue('#ff7357',0,-1.48,2.23,3.52,1.51,1.61,0,.49);
  tongue('#ff9980',.38,-.88,2.79,1.4,.33,.31);
  // Octagonal vacuum pack with a charging port on each side.
  const shell=box('shell');
  shell(plum,0,0,0,15.43,11.2,14.8);
  shell(purple,0,0,0,16.42,14.38,10.82);
  shell(pink,0,6.24,0,14.8,3.1,7.12);
  shell(purple,0,.35,-6.27,13,9.6,3.1);
  // Illuminated spiral on the rear hatch.
  shell(plum,0,.54,-7.76,8.74,8.34,.93);
  shell(cyan,0,3.47,-8.31,6.77,.81,.31);
  shell(cyan,3,1.24,-8.31,.77,3.65,.31);
  shell(cyan,-3,.56,-8.31,.77,5.02,.31);
  shell(cyan,-.72,-2.34,-8.31,5.34,.81,.31);
  shell(cyan,1.58,-.61,-8.31,.77,2.66,.31);
  shell(cyan,.36,1.12,-8.31,3.21,.81,.31);
  shell(cyan,-.86,.13,-8.31,.77,1.19,.31);
  shell(gold,0,8.15,0,7.46,1.31,4.44);
  for(const s of [-1,1]){
    shell(plum,s*8,0,0,2.3,10.9,10.7);
    shell(purple,s*8.11,0,0,2.28,7.12,13.43);
    shell(purple,s*8.11,0,0,2.28,13.24,7.08);
    shell(ivory,s*8.24,3.43,0,3.8,5.84,7.26);
    shell(ivory,s*7.22,6.59,0,3.37,2.5,6.1,-s*.48);
    shell(gold,s*5.52,7.74,0,3.25,1.6,4.9);
    shell(plum,s*10.18,3.46,0,.44,3.16,3.74);
    shell(cyan,s*10.44,3.46,0,.39,1.96,2.41);
    shell(plum,s*8.48,-2.61,0,3.4,5.14,7.18);
    shell(purple,s*9.71,-2.67,0,1.43,4.46,6.41);
    shell(cyan,s*10.5,-2.66,0,.24,1.72,3.61);
    shell(gold,s*8.48,.46,-5.67,2.46,2.45,2.33);
  }
  return model;
}
