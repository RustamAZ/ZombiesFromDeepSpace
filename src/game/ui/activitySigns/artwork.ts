import { DynamicTexture, Texture, type Scene } from '@babylonjs/core';

export const signs=['ammo','repair','workbench','cleanup','empty','drink','pilot','claw'] as const;
export type Artwork=typeof signs[number];
export const atlasSize=1024, tile=320, glyphWidth=76, glyphHeight=88;
export const columns=4, cell=atlasSize/columns, glyphTop=Math.ceil(signs.length/columns)*cell;
export const glyphs='0123456789/∞';
// The same contour defines the printed face and the sides of the physical sign.
export const contour=[
  [12,69],[44,37],[115,37],[115,20],[125,10],[195,10],[205,20],[205,37],
  [276,37],[308,69],[308,117],[302,123],[302,165],[308,171],[308,218],
  [276,250],[220,250],[220,258],[166,310],[154,310],[100,258],[100,250],
  [44,250],[12,218],[12,171],[18,165],[18,123],[12,117]
];

type Canvas=CanvasRenderingContext2D;
const purple=['#c554f2','#8a26b7','#5c197e'];
const yellow=['#fff55f','#ffca00','#ff8a00'];
const cream=['#fffdf1','#ffead3','#ceb6c9'];
const red=['#ff7564','#ff252d','#b80c21'];
const white=['#fffcff','#f2e7fa','#baa0c9'];

function plate(c:Canvas){
  // Raised enamel details with a shaded lower lip and a narrow highlight.
  const relief=(shape:Path2D,top:number,bottom:number,[light,mid,shade]:string[],depth=4)=>{
    const g=c.createLinearGradient(0,top,0,bottom);
    g.addColorStop(0,light);g.addColorStop(.24,mid);g.addColorStop(1,mid);
    c.save();
    c.translate(0,depth);
    c.shadowColor='#210d36ac';c.shadowBlur=5;c.shadowOffsetY=3;
    c.fillStyle=shade;c.fill(shape);
    c.restore();
    c.fillStyle=g;c.fill(shape);
    c.strokeStyle=light;c.lineWidth=1.6;c.stroke(shape);
  };
  const rect=(x:number,y:number,w:number,h:number,r:number,palette:string[],depth=4)=>{
    const p=new Path2D();p.roundRect(x,y,w,h,r);
    relief(p,y,y+h,palette,depth);
  };
  const shape=(d:string,y:number,h:number,palette:string[],depth=4)=>relief(new Path2D(d),y,y+h,palette,depth);
  const rotate=(x:number,y:number,angle:number,draw:()=>void)=>{
    c.save();c.translate(x,y);c.rotate(angle);draw();c.restore();
  };
  const outline=new Path2D();
  for(const [x,y] of contour)outline.lineTo(x,y);
  outline.closePath();
  c.lineJoin='round';
  relief(outline,10,295,purple,3);
  c.strokeStyle='#5e187d';c.lineWidth=4;c.stroke(outline);
  shape('M30 74L51 53H269L290 74V210L269 232H180V249H198L160 287L122 249H140V232H51L30 210Z',53,210,yellow);
  const glass=new Path2D('M42 83Q42 77 48 77H54Q63 77 63 68Q63 64 69 64H251Q257 64 257 68Q257 77 266 77H272Q278 77 278 83V203Q278 208 272 208H266Q257 208 257 217Q257 221 251 221H69Q63 221 63 217Q63 208 54 208H48Q42 208 42 203Z');
  const bg=c.createRadialGradient(159,151,15,160,146,142);
  bg.addColorStop(0,'#493156');bg.addColorStop(1,'#23162f');
  c.fillStyle=bg;c.fill(glass);c.lineWidth=2;c.strokeStyle='#461641';c.stroke(glass);
  rect(117,11,86,46,9,yellow,5);
  rect(120,12,80,10,5,['#fff994','#fff34b','#ffc204'],1);
  return {rect,shape,rotate};
}

function draw(c:Canvas,kind:Artwork){
  const {rect,shape,rotate}=plate(c);
  switch(kind){
    case 'ammo':
      rect(53,102,214,80,29,white);
      rect(59,108,202,68,24,['#301636','#32203f','#251934'],1);
      for(const s of [-1,1]) for(const i of [-1,0,1])
        rotate(160+i*39,143+s*53,-s*i*.64,()=>rect(-5,-10,10,20,3,yellow,2));
      break;
    case 'repair':
      rotate(160,141,-.78,()=>{
        shape('M-29 -88L-13 -98V-73L0 -64L13 -73V-98L29 -88L32 -60L13 -44V68Q23 94 0 96Q-23 94 -13 68V-44L-32 -60Z',-98,180,white);
        rect(-6,71,12,12,6,['#30183a','#392142','#623575'],1);
      });
      rotate(160,142,.76,()=>{
        shape('M-9 10V-60L-15 -70L-10 -98H10L15 -70L9 -60V10Z',-98,90,white);
        rect(-19,-8,38,103,10,['#ffd03a','#ff9411','#b74e00']);
        rect(-24,-11,48,16,5,yellow);rect(-9,17,7,54,3,yellow,2);
        rect(-6,76,12,12,6,['#b04500','#932600','#ffb816'],1);
      });
      break;
    case 'workbench':
      for(const x of [98,222]){
        rect(x-10,91,20,117,4,['#b461c0','#6c367e','#431844']);
        rect(x-15,76,30,26,4,yellow);
      }
      for(const y of [111,159]){
        rect(75,y,170,32,4,['#ff649b','#ff1762','#9d134a']);
        for(let x=80;x<217;x+=52)
          shape(`M${x} ${y+31}l24 -30h25l-24 30Z`,y,32,white,1);
      }
      break;
    case 'cleanup':
      for(const [x,y,s] of [[109,110,1],[80,151,.62]])
        rotate(x,y,0,()=>{c.scale(s,s);shape('M0 -23L6 -6L21 0L6 6L0 23L-6 6L-21 0L-6 -6Z',-22,42,yellow);});
      rotate(168,142,.52,()=>{
        rect(-10,-81,20,98,7,['#ffc354','#ff780c','#bb3700']);
        shape('M-28 7H28L52 63H23L14 44L16 63H-14V35L-21 63H-52Z',7,56,yellow);
        rect(-43,-3,86,21,5,['#85d5ff','#387aff','#203999']);
      });
      break;
    case 'claw':
      shape('M155 80Q160 71 165 80L187 117L231 124Q242 126 234 135L202 165L209 204Q211 214 201 210L160 190L119 210Q109 214 111 204L118 165L86 135Q78 126 89 124L133 117Z',76,135,yellow,6);
      shape('M160 86L169 108L151 125L102 132L139 121Z',86,46,['#ffffc6','#fff572','#ffcf16'],1);
      break;
    case 'pilot':
    case 'empty':
      for(const x of kind==='pilot'?[96,145,194]:[81,122,163]){
        rect(x,124,31,66,4,yellow);
        shape(`M${x+2} 123v-13l13 -22l14 22v13Z`,88,36,red);
        if(kind==='pilot')rect(x-1,182,33,12,3,yellow,3);
      }
      if(kind==='pilot')break;
      shape('M175 146L193 128H233L251 146V182L233 200H193L175 182Z',128,72,red);
      rect(206,141,14,32,4,cream,2);rect(206,179,14,12,3,cream,2);
      for(const i of [0,1])rotate(211+25*i,98+i*11,.28+i*.65,()=>rect(-5,-13,10,24,3,['#ffdd72','#ff891d','#b84508'],2));
      break;
    case 'drink':
      rect(133,77,54,16,4,cream);
      shape('M138 100H182V110L196 125V194Q196 200 190 200H130Q124 200 124 194V125L138 110Z',100,98,cream);
      rect(135,137,50,37,4,['#28132d','#392743','#86536f'],1);
      for(const s of [-1,1]) for(const j of [-1,1])
        rotate(160+s*74,143+j*23,s*j*.38,()=>rect(-14,-5,28,10,3,yellow,2));
  }
}

// Upload once. Changing ammunition only moves UVs to the corresponding digits.
export function makeAtlas(scene:Scene){
  const texture=new DynamicTexture('activity-atlas',atlasSize,scene,true,Texture.TRILINEAR_SAMPLINGMODE);
  texture.hasAlpha=true;
  const c=texture.getContext() as Canvas;
  signs.forEach((kind,i)=>{
    c.save();c.translate(i%columns*cell,Math.floor(i/columns)*cell);
    c.scale(cell/tile,cell/tile);draw(c,kind);c.restore();
  });
  const colors=['#fff5df','#adf72c','#ffbe27','#ff493d'];
  c.textAlign='center';c.textBaseline='middle';c.font='1000 80px "Arial Black",system-ui,sans-serif';
  colors.forEach((color,row)=>{
    c.fillStyle=color;
    for(let i=0;i<glyphs.length;i++)
      c.fillText(glyphs[i],(i+.5)*glyphWidth,glyphTop+(row+.5)*glyphHeight-2,glyphWidth-6);
  });
  texture.update();
  return texture;
}
