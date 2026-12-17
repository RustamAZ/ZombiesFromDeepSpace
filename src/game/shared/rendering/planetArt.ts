import type { PlanetType } from '../../systems/galaxy/config';

const palettes:Record<PlanetType,readonly [string,string,string,string]> = {
  ocean:['#146dda','#30d0ed','#4ad199','#c1ef5a'],
  lava:['#492345','#a63743','#ff6726','#ffd54d'],
  ice:['#3492d7','#71e7ff','#aceaff','#efffff'],
  desert:['#cb4c31','#f88735','#ffb850','#ffe58c'],
  jungle:['#114e43','#238c52','#79d742','#e3ef53'],
  moon:['#565d8c','#8489aa','#b2bdda','#e2edfa'],
  giant:['#cf5c22','#fa9824','#ffcb3d','#fff4aa'],
  amethyst:['#6433ba','#9856e5','#d982ff','#ffdbfc'],
  coral:['#b12066','#f14972','#ff9983','#ffda91'],
  storm:['#143b94','#4063d8','#56c4ff','#dcfbff']
};

// Use the same shaded sprite on the cabin display, chart and destination card.
export function planetArt(type:PlanetType,size:number):HTMLCanvasElement {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const c=canvas.getContext('2d')!;
  const [base,mid,high,light]=palettes[type];
  c.translate(size/2,size/2);
  c.scale(size/320,size/320);
  c.rotate(type==='storm' || type==='ice' ? .34 : -.32);
  const ring=(front:boolean)=>{
    if(type!=='giant' && type!=='amethyst' && type!=='ice')return;
    c.lineWidth=13;
    c.strokeStyle=front ? (type==='giant'?'#ffeb88':light) : mid;
    c.beginPath();c.ellipse(0,0,149,32,0,front?0:Math.PI,front?Math.PI:Math.PI*2);c.stroke();
    c.lineWidth=3;c.strokeStyle=light;
    c.beginPath();c.ellipse(0,0,159,38,0,front?0:Math.PI,front?Math.PI:Math.PI*2);c.stroke();
  };
  const oval=(x:number,y:number,w:number,h:number,color:string)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
  };
  const glow=c.createRadialGradient(0,0,101,0,0,152);
  glow.addColorStop(0,mid+'9a');glow.addColorStop(1,base+'00');
  c.fillStyle=glow;c.fillRect(-155,-155,310,310);
  ring(false);
  c.save();
  c.beginPath();c.arc(0,0,110,0,Math.PI*2);c.clip();
  c.fillStyle=mid;c.fillRect(-110,-110,220,220);
  if(type==='moon'){
    for(const [x,y,r] of [[-60,-46,24],[12,-80,10],[58,-12,32],[-28,44,21],[14,58,8],[-82,18,8],[55,79,13],[-14,-8,6]]){
      oval(x,y+4,r+2,r,high);oval(x,y,r+2,r,base);oval(x+2,y+4,r-2,r-5,'#707899');
    }
  } else if(type==='ocean'||type==='jungle'||type==='lava'){
    c.fillStyle=base;c.fillRect(-110,-110,220,220);
    // Contours wrap around the sphere instead of ending at the disk edge.
    // Draw one horizontal span per colour change instead of thousands of individual pixels.
    for(let y=-109;y<110;y++){
      const radiusSq=12100-y*y, end=Math.ceil(Math.sqrt(radiusSq));
      const v=Math.asin(y/110)*5, phase=Math.cos(2*v);
      let start=1-end, color=base;
      for(let x=start;x<=end;x++){
        let next=base;
        if(x<end){
          const u=Math.atan2(x,Math.sqrt(radiusSq-x*x))*4+(type==='jungle'?3:0);
          const n=Math.sin(u+phase)+.58*Math.cos(v*1.6-u*.7)+.35*Math.sin(3*u+v)+.16*Math.sin(u*5-4*v);
          const value=type==='lava' ? 1.35-Math.abs(n)*3 : n;
          next=value>1.08?light:value>.39?high:value>-.12?mid:base;
        }
        if(color===next)continue;
        if(color!==base){
          c.fillStyle=color;
          c.fillRect(start,y,x-start,1);
        }
        start=x;
        color=next;
      }
    }
    if(type!=='lava'){
      for(const [x,y,w] of [[-56,26,34],[51,-45,46],[24,-34,24],[-40,-65,30],[37,62,33]])
        oval(x,y,w,4,'#e1ffffbc');
      oval(0,-110,77,18,'#d7fbff');
    }
  } else {
    let y=-125;
    const bands=type==='ice'||type==='amethyst'? [light,high,mid,high,base,mid,high,light] :
      [high,light,mid,base,high,light,high,mid,base,high,mid,light,high,base];
    for(const [i,col] of bands.entries()){
      y+=240/bands.length*(1+.43*Math.sin(i*3.8));
      const bend=type==='storm'?14:type==='ice'?21:5;
      c.fillStyle=col;c.beginPath();c.moveTo(-115,120);
      for(let x=-115;x<=115;x+=5)c.lineTo(x,y+.0014*x*x+bend*Math.sin(x*.044+i*.67));
      c.lineTo(115,120);c.fill();
    }
    if(type==='giant'||type==='storm'){oval(42,27,29,12,light);oval(44,27,21,8,base);}
  }
  const shade=c.createRadialGradient(-40,-63,3,-30,-44,158);
  for(const [p,color] of [[0,'#ffffff66'],[.47,'#ffffff00'],[.68,'#190a3812'],[.69,'#1c194437'],[.84,'#130d467a'],[1,'#130d46d9']] as const)
    shade.addColorStop(p,color);
  c.fillStyle=shade;c.fillRect(-112,-112,224,224);
  c.beginPath();c.arc(0,0,110,0,Math.PI*2);c.lineWidth=6;c.strokeStyle='#ffffff55';c.stroke();
  c.strokeStyle=light;c.lineCap='round';c.beginPath();c.arc(0,0,98,3.8,4.35);c.stroke();
  c.restore();ring(true);
  return canvas;
}
