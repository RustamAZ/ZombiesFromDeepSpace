import { voxelModel, type BoxBuilder } from '../../PassengerVisual';

// Dimensions in voxel units. The passenger faces +Z. Each group uses a local pivot.
const heads = [
  { style:'pilot',hair:'#339ac5',shade:'#23577f',skin:'#ffc18a',helmet:true },
  { style:'ponytail',hair:'#6e353c',shade:'#47202c',skin:'#ffba82',helmet:false },
  { style:'star',hair:'#ef5074',shade:'#a02c57',skin:'#ffbf94',helmet:true }
] as const;
const suit='#ffebd4',boot='#613b67',dark='#392744',light='#69fff7';
const cream='#fff4dc',ink='#352435', sides=[-1,1];

export type Part='body'|'head'|'eyes'|'leftArm'|'rightArm'|'leftLeg'|'rightLeg';

type Box=BoxBuilder<Part>;

export function astronautModel(seed:number){
  const model=voxelModel<Part>();
  const {box}=model;
  addSuit(box);
  const head=heads[(seed>>>0)%heads.length];
  addHead(box,head);
  return {...model,helmet:head.helmet};
}

function addSuit(box:Box){
  const body=box('body'),trim='#ff8715';
  // Pressure suit, collar, harness, buckle and mission patch.
  body(suit,0,5.1,0,10.6,11.4,7.2);
  body(boot,0,9.3,0,11.6,3,7.7);
  body(suit,0,7,3.8,7.3,5.9,.65);
  body(dark,0,2.4,0,11.4,1.9,7.95);
  body(boot,0,2.45,4.2,3.4,2.5,1.1);
  body(light,0,2.45,4.82,1.96,1.25,.25);
  body(cream,0,11.1,0,14.4,1.3,10.4);
  body(cream,0,11.1,0,11.6,1.32,13.2);
  body(dark,0,11.9,0,12.4,.4,10.2);
  body(boot,0,6.6,4.22,2.9,2.1,.24);
  body(boot,0,6.6,4.23,1.9,3,.25);
  body('#eb6689',0,6.55,4.44,4.5,.57,.25,.43);
  body(cream,-.55,7.25,4.38,.49,.5,.18);
  // Rucksack with twin tanks, webbing, top roll and illuminated charge meter.
  body(dark,0,6.1,-5.1,11,11,3.7);
  body(boot,0,5.4,-7,9.6,8.5,1.2);
  body(trim,0,5.5,-7.72,6,1.1,.45);
  body(boot,0,10,-6,13.6,2.6,4.4);
  body(boot,0,10,-6,13.65,4.4,2.6);
  body(dark,0,8.1,-7.65,5.6,2,.25);
  for(let i=-1;i<=1;i++)body(light,i*1.35,8.1,-7.86,.8,1,.28);
  for(const s of sides){
    body(boot,s*4.12,7,3.85,1.3,7,1);
    body(trim,s*4.12,9.15,4.45,1.4,2,.7);
    body(trim,s*5.45,5.5,-5.86,1.1,5,2.3);
    body(dark,s*3.35,10,-6,1,4.6,4.6);
    body(dark,s*6.86,10,-6,.23,2,2);
    body(trim,s*4,.6,3.35,2.8,2,1.5);
    const arm=box(s<0?'leftArm':'rightArm');
    arm(trim,0,-.8,0,3.9,3.4,4.75);
    arm(suit,0,-3.45,.25,3.5,3.8,4.1);
    arm(trim,0,-4.55,.45,3.65,1.15,4.22);
    arm(dark,0,-5.6,.67,3.6,1.1,4.15);
    arm(boot,0,-7.05,1,3.8,2.6,4.6);
    arm(boot,-s*1.67,-6.32,2.56,1.5,1.75,2);
    arm(dark,0,-8.25,1.2,3.36,.62,3.8);
    const leg=box(s<0?'leftLeg':'rightLeg');
    leg(suit,0,-3.45,0,4.38,7.55,5.5);
    leg(trim,0,-6.74,0,4.51,1.48,5.74);
    leg(boot,0,-8.52,.52,4.62,2.35,6.75);
    leg(dark,0,-10,.55,4.75,1,6.94);
    leg(boot,0,-8.9,3.88,4.57,1.3,1);
    leg(trim,0,-7.97,3.91,2.5,.5,.23);
  }
  body(cream,-4.43,5.2,4.66,1.93,2.86,.42,-.14);
  body(trim,-4.5,5.6,4.93,1.23,.56,.23,-.14);
}

function addHead(box:Box,{style,hair,shade,skin}:typeof heads[number]){
  const head=box('head'),eyes=box('eyes');
  // Sculpted silhouette around the face. The eyes sit just in front of the glasses.
  head(skin,0,-1.05,0,12.6,11.4,10.7);
  head(skin,0,-6,0,10.6,2.4,10.2);
  head(shade,0,.7,-3.2,14.6,12.6,7);
  head(hair,0,4.25,.12,15.2,5.5,10.9);
  head(hair,0,6.96,-.3,11.5,2.56,8.8);
  head(hair,0,4.38,5.29,12,2.35,1.44);
  for(const s of sides){
    head(skin,s*6.45,-2.14,1.35,1.92,3.22,3.05);
    head(hair,s*6.94,.97,.55,2.7,6.4,8.77);
    head(shade,s*7.53,2.77,.25,2.12,1.81,10.24);
    head(ink,s*3.1,.25,5.62,5.75,4.84,1.12);
    head(ink,s*5.9,.56,3.36,.95,1.03,4.9);
    eyes(cream,s*3.1,0,6.23,4.53,3.7,.32);
    eyes(ink,s*2.7,-.02,6.49,1.36,2.06,.27);
    eyes('#ffffff',s*2.7+.3,.56,6.68,.51,.6,.16);
    head('#f47c66',s*4.92,-2.93,5.4,1.74,.72,.28);
  }
  head(ink,0,.66,5.86,1.4,.78,.64);
  head('#482032',0,-3.39,5.48,6.82,1.55,.42);
  head('#482032',0,-4.4,5.48,5.98,1.62,.45);
  head('#482032',0,-5.3,5.43,4.91,.95,.45);
  head(cream,.83,-3.01,5.83,1.8,.82,.39);
  head('#ff5160',-.29,-5.07,5.82,3.65,1.11,.61);
  head('#ff8280',-.27,-4.56,5.87,2.49,.52,.57);
  if(style!=='pilot'){
    // High ponytail with a chunky tie at the back of the helmet.
    const tie=style==='star'?'#68234b':'#ffb51c';
    head(tie,3.8,6.51,-7.95,4.7,4.3,4.5,-.4,-.3);
    head(hair,5.48,7.17,-10.65,5.9,5.36,5.65,-.35,-.3);
    head(hair,7.46,4.54,-11.65,5.48,5.9,5.71,-.29);
    head(shade,7.56,1.56,-11.48,4.89,3.5,4.81,-.32);
    head(hair,9.21,.43,-11.43,4.38,3.36,4.6,-.49);
    for(const s of sides){
      head(shade,s*6.16,-3.3,1.18,2.4,6.41,6.55);
      head(hair,s*6.1,-2.61,4.21,1.65,6.27,1.36,-s*.13);
    }
    head(hair,1.51,4.24,5.91,5,3.19,1.81,.16);
    head(hair,-2.47,4.6,5.82,3.66,3.25,1.72,-.28);
    head(hair,5.48,4.11,4.88,3.65,3.4,3.41,.4);
  }
  if(style==='ponytail'){
    head(hair,-6.14,4.06,4.07,3.78,4.02,3.16,-.51);
    head('#974f50',1.64,4.72,6.84,2.7,.73,.32,.16);
    return;
  }
  if(style==='pilot')head(hair,.42,3.46,5.99,2.44,2.15,1.4,-.14);
  head(dark,0,5.86,5.9,13,1.58,1.41);
  for(const s of sides){
    head('#b6511c',s*3.24,5.96,5.7,5.21,3.56,1.84);
    head('#ff8715',s*3.24,6.26,6.59,5.24,3.32,1.23);
    head('#773839',s*3.24,6.27,7.27,3.65,1.98,.37);
    head('#ffaf69',s*3.24+.7,6.69,7.5,1.16,.52,.14);
  }
  if(style==='star'){
    const gold='#ffcb34';
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      head(gold,6.39+Math.sin(a),3.49+Math.cos(a),6.79,1.28,1.84,.5+i*.025,-a);
    }
    head('#ffeb72',6.39,3.49,7,1.9,1.83,.34);
  }
}
