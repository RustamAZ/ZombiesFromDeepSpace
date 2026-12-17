import { tomatoColors, tomatoVoxels } from '../../src/game/entities/enemies/ChefZombie/tomato.ts';

// The same palette slots are used in both specialist VOX files. Slots 10/11 stay protected.
export const colors=[
  '#fff5db','#e5cdb5','#b89583','#c63832',...tomatoColors,
  '#56372f','#885540','#ad7853','#bac3d3','#778092',
  '#484e64','#303245','#ffb82e','#ffd85b','#faffed','#eb7763'
];

export function dressWalker(kind,box,put){
  const chef=kind==='chef';
  for(const x of [7,15]){
    box(x,x+6,7,18,0,2,38);
    box(x,x+6,8,17,3,3,39);
    box(x+1,x+5,7,7,2,2,39);
    box(x+1,x+5,7,7,0,0,22);
    box(x+1,x+5,9,10,4,4,38);
  }
  // Opposing stepped brows sit above the moving whites.
  for(let i=0;i<9;i++){
    const z=43-Math.floor(i/4);
    box(5+i,5+i,3,5,z,z+1,22);
    box(16+i,16+i,3,5,43+Math.floor(i/4),44+Math.floor(i/4),17);
  }
  if(chef){
    // Gathered toque, folded brim and a splash of tomato sauce.
    box(13,24,9,21,46,52,30);
    box(14,25,8,9,47,51,29);
    box(13,26,8,21,46,47,31);
    box(13,26,7,21,47,48,29);
    for(const [x,w,h] of [[8,5,57],[13,5,59],[18,5,58],[23,4,56]]){
      box(x,x+w-1,8,22,52,h-1,30);
      box(x,x+w-2,7,21,53,h-1,29);
      box(x+1,x+w-2,8,20,h,h,47);
    }
    box(10,26,9,21,51,52,29);
    for(const [x,z,r] of [[23,54,1],[21,55,0],[24,56,0],[25,53,0],[22,52,0],[19,49,0]]){
      box(x-r,x+r,z>=52?6:7,8,z-r,z+r,32);
    }
    for(const x of [9,19])box(x,x+1,10,10,16,22,30);
    box(7,22,10,10,12,17,29);
    box(8,21,9,9,12,16,30);
    box(7,22,9,9,17,18,29);
    box(7,22,21,21,17,18,30);
    for(const [x,z] of [[10,13],[11,13],[11,14],[12,14],[11,15],[9,16],[14,15],[18,12],[19,13]])put(x,9,z,32);
    for(const x of [7,22])box(x,x,10,12,12,14,31);
    // Hand-held produce. Only the throwing hand releases its fruit.
    for(const cx of [3,26]){
      tomatoVoxels((x,d,h,c)=>put(cx+x,3+d,24+h,33+c));
      box(cx-1,cx+1,2,4,20,20,1);
    }
    return;
  }
  // Heavy belt, buckle, torn sleeves, drool and an old patch across the nose.
  for(const x of [0,23]){
    box(x+1,x+5,10,18,18,23,7);
    box(x,x+6,10,16,20,23,7);
    box(x,x+6,9,10,18,22,18);
    box(x,x+6,8,9,18,18,8);
    box(x,x+6,4,8,16,20,1);
  }
  box(7,22,10,20,18,22,7);
  box(7,22,10,21,14,16,38);
  box(7,22,9,9,15,16,39);
  for(const x of [8,19])box(x,x+2,8,9,13,17,40);
  box(12,17,8,9,13,17,42);
  box(13,16,7,7,14,16,38);
  box(12,17,7,7,17,17,41);
  box(13,14,3,5,35,37,2);
  box(13,14,2,2,36,37,1);
  box(8,9,3,4,25,27,25);
  box(8,8,3,3,23,26,23);
  put(8,3,27,26);
  for(const x of [2,24])box(x,x+3,9,10,19,19,8);
  box(4,6,9,11,21,22,1);
  // A single gripped armour plate with chamfered corners and a raised skull.
  for(let x=14;x<=29;x++)for(let z=2;z<=24;z++){
    const a=Math.min(x-14,29-x),b=Math.min(z-2,24-z);
    if(a+b<2)continue;
    const edge=!a||b<=1;
    put(x,2,z,44);
    put(x,1,z,edge?42:43);
    if(edge)put(x,0,z,z===24?41:42);
    else if(a>=2 && (z>=19&&z<=21 || z>=5&&z<=7))
      put(x,0,z,((x-z+24)%6)<3?45:44);
    else if(a===1)put(x,0,z,42);
  }
  for(const x of [16,26])for(const z of [3,22])box(x,x+1,0,0,z,z+1,44);
  for(const [row,pattern] of ['01111110','11111111','10011001','10011001','11111111','01111110','00101010'].entries())
    for(let i=0;i<8;i++)if(pattern[i]==='1')put(18+i,0,17-row,29);
  for(const x of [14,28])box(x,x+1,0,0,11,15,42);
  box(24,27,3,4,16,19,38);
}

export function walkArms(kind,swing,bob){
  if(kind==='chef')return {Arm_R:[-25+5*swing,2,-31+4*bob],Arm_L:[-4-4*swing,0,17]};
  if(kind==='tank')return {Arm_R:[8+17*swing,4,-21],Arm_L:[-6+2*bob,-4,9+3*swing]};
  return {};
}

// The strike always lands at clip time .20. Runtime stretches windup independently.
export function attackFrames(kind){
  const chef=kind==='chef';
  const frame=(time,body,head,right,left,tongue)=>[time,{
    Body:body,Head:head,Arm_R:right,Arm_L:left,Tongue:[tongue],Tip:[tongue*.6],
    Eye_L:[0,0,0,0,0,-.55],Eye_R:[0,0,0,0,0,-.55]
  }];
  const ready=t=>frame(t,[4],[-3],chef?[-25,2,-31]:[8,4,-21],chef?[-4,0,17]:[-6,-4,9],0);
  return [ready(0),...(chef?[
    frame(.08,[-7,-4,-10],[3,6,15],[-44,-26,-48,-3,-1,2],[1,0,20],9),
    frame(.14,[-10,-5,-12],[4,7,20],[-58,-37,-43,-4,-1,3],[3,0,24],15),
    frame(.20,[12,6,13],[-9,-5,-11],[-28,0,-16,0,-4,1],[-5,0,22],-16),
    frame(.27,[16,8,16],[-13,-6,-13],[18,1,-10,0,-3],[-7,0,25],-10),
    frame(.38,[9,3,5],[-5,0,-4],[14,2,-21],[-6,0,17],18)
  ]:[
    frame(.095,[-8,2,-19],[5,4,14],[-7,3,-54],[-5,0,21],9),
    frame(.15,[-11,3,-25],[9,1,18],[-13,3,-61],[-3,0,28],16),
    frame(.20,[16,0,13,0,-3],[-8,0,-12],[-19,0,-8,0,-5,1],[-17,-3,13,0,-2],-13),
    frame(.27,[17,0,14,0,-2],[-9,0,-13],[-14,0,-10,0,-3],[-15,-3,14],-9),
    frame(.39,[8,0,3],[-5,0,-2],[6,0,-16],[-8,-4,10],17)
  ]),ready(.5)];
}
