import { icon, type GameIcon } from '../components/gameIcons';

// Illustrations share a 100 × 100 grid. Layers run from the back to the lit front edge.
const panel = (x:number,y:number,w:number,h:number,r:number,fill:string,stroke='none',weight=2) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${weight}"/>`;
const row = (n:number, draw:(i:number)=>string) => Array.from({length:n},(_,i)=>draw(i)).join('');
const lamp = (x:number,y:number,w:number,color='#68ffff') =>
  panel(x-2,y-2,w+4,9,3,'#182c42')+panel(x,y,w,5,2,color)+panel(x+2,y,w-4,2,1,'#fff9ce');
const pearl='#fff0d9', shade='#c39e91', dark='#182439', cyan='#4ffaff', gold='#ffc02e', teal='#119fa2';

function machine(kind:'orange'|'green'|'blue'|'red') {
  const ice=kind==='blue', cola=kind==='red', mirrored=ice||kind==='green';
  const [trim,body,glow,can]={
    orange:['#157e89',pearl,'#ffb416','orangeSoda'],
    green:['#0d685f',pearl,'#aeff13','ammoSoda'],
    blue:['#1585d6','#e1efff',cyan,'frostCola'],
    red:['#8c1229','#f42931','#ff9936','cola']
  }[kind] as [string,string,string,GameIcon];
  const x = mirrored?16:37, key = mirrored?63:16;
  const rows = ice?2:3;
  return `
    ${panel(12,13,78,83,10,dark)}
    ${panel(12,9,78,82,10,trim)}
    <path d="M75 11L87 16V80L74 89Z" fill="#081329" opacity=".32"/>
    ${panel(9,8,72,83,10,body,dark,2.5)}
    ${panel(12,11,66,74,8,'none','#ffffff80')}
    ${panel(23,3,44,12,5,trim,dark)}
    ${lamp(28,6,34,glow)}
    ${panel(x-2,18,44,54,5,trim,dark)}
    ${panel(x,20,40,50,4,'#102537',glow)}
    ${row(rows,j=>`<g transform="translate(${x+1} ${22+j*47/rows})">
      ${row(3,i=>`<g transform="translate(${i*12} 0) scale(.22 ${ice ? .34 : .22})">${icon(can).replace('<svg ','<svg width="64" height="64" ')}</g>`)}
      ${panel(0,47/rows-3,38,2,1,glow)}
    </g>`)}
    <path d="M${x+1} 22h28l-28 32z" fill="#fff" opacity=".16"/>
    ${panel(key,19,14,49,4,dark)}
    ${lamp(key+2,24,10,glow)}
    ${panel(key+2,36,10,18,4,glow)}
    ${panel(key+4,38,6,3,1,pearl)}
    ${panel(key+3,59,8,3,1,glow)}
    ${panel(26,75,38,13,4,dark,trim)}
    ${lamp(33,76,24,glow)}
    ${ice?'<path fill="#f3ffff" stroke="#90d5ff" d="M6 22Q7 6 16 6Q22 1 32 4Q51 -2 65 5Q83 2 89 19L78 15L74 25L71 13L61 10L32 10L18 15L15 25L12 17Z"/>':''}`;
}

function zombie(stage:number) {
  const skin=['#c9dd43','#85dfaa','#62cdf1','#94f3ff'][stage];
  const side=['#889631','#3f9f92','#3986ce','#3986ce'][stage];
  return `<g transform="rotate(${stage===3?6:-7} 50 50)">
    <path d="M42 22L39 4H50V14H56V7H65V23" fill="#453342" stroke="${dark}" stroke-width="4"/>
    <path d="M12 19L77 17L91 24V79L79 89H12Z" fill="${side}" stroke="${dark}" stroke-width="4"/>
    ${panel(12,19,66,68,4,skin)}
    <path d="M14 30V20H75M79 33H86V45H79" stroke="#fffee4" stroke-width="4" opacity=".5" fill="none"/>
    <path d="M14 67H21V61H28M66 23H73V29H66" stroke="${side}" stroke-width="6" fill="none"/>
    ${row(2,i=>panel(15+32*i,30,26,25,1,'#fff3d1','#302638',5)+panel(28+28*i,39,7,9,0,dark))}
    ${panel(22,61,49,23,1,'#36172a','#99374a',4)}
    <path d="M29 61h9v8h-9zM55 61h9v6h-9zM58 78h8v6h-8z" fill="${pearl}"/>
    <path d="M30 81Q35 72 51 77L48 92Q46 98 27 93Z" fill="#ff606e" stroke="#962c4a" stroke-width="3"/>
    <path d="M41 78L38 86" stroke="#c93b53" stroke-width="3"/>
    ${stage>=2?'<path d="M8 32L13 16 34 12 48 15 73 11 87 18 92 32 80 28 76 41 70 24 48 22 42 30 35 23 22 24 18 37 15 27Z" fill="#d5ffff" stroke="#85defe" stroke-width="2"/>':''}
    </g>
    ${stage===3?`<path d="M3 32L18 9 75 4 96 24 93 86 79 96 12 95 4 83Z" fill="#3ecaff66" stroke="#87faff" stroke-width="4"/>
    <path fill="#e1ffff" opacity=".65" d="M8 34L22 12 67 7 28 21 9 52ZM9 70L71 10 80 15 10 83ZM90 49L90 83 75 92 39 92 81 80Z"/>`:''}`;
}

const sprouts=`<path d="M49 73V43Q52 16 89 15Q85 46 51 44Q43 17 12 25Q23 50 49 44" fill="#aee524" stroke="#35672d" stroke-width="4"/>
  <path d="M49 62V43L75 25M49 44L25 31" fill="none" stroke="#60942d" stroke-width="4"/>`;
const belt=`${panel(7,62,88,25,11,'#8997a4',dark,4)}${panel(12,66,78,16,7,dark)}
  ${row(5,i=>`<circle cx="${22+i*15}" cy="74" r="5" fill="#637184"/><circle cx="${21+i*15}" cy="73" r="2" fill="#cfe5eb"/>`)}`;
const bullet=`<path d="M0 39V13L7 1 14 13V39Z" fill="#ffa51d" stroke="${dark}" stroke-width="2.5"/>
  ${panel(0,19,14,15,1,teal)}${panel(3,12,4,24,2,'#fff6b977')}`;
const orb=`<path d="M16 16H78V76H16Z" fill="#102c42"/>
  <circle cx="45" cy="43" r="14" fill="#ffb024"/><ellipse cx="45" cy="43" rx="24" ry="5" stroke="#fff499" stroke-width="3" fill="none" transform="rotate(-20 45 43)"/>
  <path d="M22 25H28M64 24H71M26 56H30" stroke="${cyan}" stroke-width="4"/>`;
const base=(body:string,light:string)=>`<path d="M8 81L16 65H81L93 81V91H8Z" fill="${body}" stroke="${dark}" stroke-width="4"/>
  ${panel(20,68,56,7,2,light)}${panel(36,80,27,6,2,gold)}`;

const illustrations={
  orangeMachine:()=>machine('orange'), greenMachine:()=>machine('green'),
  blueMachine:()=>machine('blue'), redMachine:()=>machine('red'),
  zombie:()=>zombie(0), chill:()=>zombie(1), frostbite:()=>zombie(2), frozen:()=>zombie(3),
  pad:()=>`<path d="M5 57L20 30H77L96 56V72L82 81H17L5 71Z" fill="#243548" stroke="${dark}" stroke-width="4"/>
    <path d="M4 57L20 28H77L96 57L82 70H17Z" fill="#4a5169" stroke="#ffaa21" stroke-width="5"/>
    <path d="M15 54L26 36H72L85 54L76 62H23Z" stroke="#ffc137" stroke-width="3" fill="none" stroke-dasharray="14 5"/>
    <path d="M49 41V56M37 48H61" stroke="#fff3c9" stroke-width="5"/><path d="M8 58L11 55M89 55L92 58" stroke="${cyan}" stroke-width="4"/>`,
  sprout:()=>`<ellipse cx="49" cy="78" rx="40" ry="14" fill="#9d593c" stroke="#713e2d" stroke-width="4"/>
    <ellipse cx="49" cy="74" rx="30" ry="9" fill="#573127"/>${sprouts}`,
  bed:()=>`${panel(7,37,86,54,9,'#7c964f',dark,4)}${panel(6,39,88,30,7,pearl)}
    <path d="M11 53L20 33H80L90 53Z" fill="#543531" stroke="${shade}" stroke-width="4"/>
    ${lamp(34,58,32,gold)}${panel(36,75,28,8,3,'#4e652f')}
    <g transform="translate(15 -5) scale(.7)">${sprouts}</g>`,
  ammo:()=>`${row(3,i=>`<g transform="translate(${16+i*25} 6) scale(1.35)">${bullet}</g>`)}
    ${panel(5,55,90,35,6,teal,dark,4)}${panel(6,54,88,27,5,pearl)}${panel(17,58,66,19,3,'#5d7683')}
    ${lamp(25,65,50)}${panel(5,76,17,13,2,teal)}${panel(78,76,17,13,2,teal)}`,
  conveyor:()=>`${panel(6,17,52,59,6,'#68822e',dark,4)}${panel(4,14,56,12,3,'#ec9025',dark)}
    ${panel(12,31,42,27,4,'#112538',pearl,3)}
    ${row(3,i=>`<path d="M${19+10*i} 52v-11l4-6 4 6v11" fill="${cyan}"/>`)}
    ${row(2,i=>`<g transform="translate(${62+i*16} 21)">${bullet}</g>`)}${belt}`,
  barricade:()=>`${row(2,i=>panel(6+i*69,20,19,66,4,'#ff9b23',dark,3)+panel(5+i*69,26,21,10,2,shade)+panel(5+i*69,70,21,10,2,shade))}
    ${row(2,i=>`<g transform="rotate(${i?22:-22} 50 53)">${panel(15,43,70,18,2,i?'#bc602e':'#df803c','#642f24',3)}
    ${panel(24,46,46,3,1,'#ffb261')}${panel(20,50,4,4,1,dark)}${panel(76,50,4,4,1,dark)}</g>`)}
    <path d="M59 37L67 41 59 58 51 54Z" fill="${pearl}"/>`,
  bench:()=>`${panel(9,12,82,79,9,teal,dark,4)}${panel(18,20,64,69,4,'#734848')}
    ${panel(25,25,50,27,4,'#104250',cyan)}<path d="M44 30L58 42M51 45L61 35M38 47L51 36" stroke="${cyan}" stroke-width="5"/>
    ${panel(3,56,94,12,3,pearl,dark,3)}${lamp(34,12,32,gold)}
    ${panel(19,70,30,18,2,shade)}${panel(54,70,26,18,2,'#758a36')}${lamp(22,74,23,gold)}`,

  generator:()=>`${panel(4,32,92,48,16,'none','#41bfe7',9)}
    ${panel(21,24,58,56,8,'#0e71c0',dark,4)}${panel(28,27,43,48,7,'#21dfff')}
    ${panel(32,32,6,37,2,'#acffff')}${panel(29,6,42,18,8,'#3f6288',dark,3)}
    ${panel(13,16,74,16,7,pearl,dark,3)}${lamp(34,21,32)}
    ${panel(10,71,80,20,7,'#34527b',dark,4)}${lamp(30,78,40)}
    <g transform="translate(49 51)" stroke="white" stroke-width="3">${row(6,i=>`<path transform="rotate(${60*i})" d="M0 0V-16M-5 -14L0 -9 5 -14" fill="none"/>`)}</g>`,
  kiosk:()=>`${panel(10,14,80,73,6,'#cf7050',dark,4)}${panel(16,23,68,47,3,dark)}
    ${row(6,i=>panel(5+i*15,11,15,23,5,i%2?gold:'#ff6535'))}
    ${panel(5,66,90,10,3,pearl)}${lamp(32,79,36,gold)}
    <path d="M31 49Q32 37 50 37Q68 37 69 49ZM32 57H68V63H32Z" fill="#ffb535"/>
    <path d="M32 53H68" stroke="#adf33a" stroke-width="4"/>`,
  claw:()=>`${panel(9,8,82,86,8,'#9b37ba',dark,4)}
    ${panel(17,19,66,47,3,'#3e175e','#ff66de',3)}
    <path d="M51 18V33L41 40 44 47M51 33L61 40 58 47" fill="none" stroke="${gold}" stroke-width="4"/>
    ${row(5,i=>`<circle cx="${28+i*11}" cy="${56+i%2*4}" r="8" fill="${[gold,cyan,'#ff6794','#cf90ff',pearl][i]}"/>`)}
    ${panel(5,63,90,13,4,'#e943aa',dark,3)}${panel(38,65,23,8,2,cyan,dark)}
    ${lamp(27,10,46,'#ff58f1')}${panel(14,60,10,10,5,'#ff394b',dark)}${panel(70,65,13,6,3,'#ff2232',dark)}
    <path d="M50 75L53 81 60 81 55 86 56 92 50 89 44 92 45 86 40 81 47 81Z" fill="${gold}"/>`,
  plush:()=>`${panel(11,79,78,14,7,'#5871a0',dark,3)}${lamp(35,83,30,gold)}
    ${row(2,i=>`<g transform="rotate(${i?13:-13} 50 47)">${panel(36+i*11,5,17,37,9,pearl,dark)}${panel(41+i*11,10,8,25,4,'#fc7ca0')}</g>`)}
    ${panel(29,44,42,38,16,'#ffc4c6',dark,4)}${panel(20,25,60,42,21,pearl,dark,3)}
    ${row(2,i=>panel(33+26*i,42,8,11,4,dark)+panel(25+40*i,53,10,4,2,'#ff7aa1')+panel(25+33*i,70,17,12,6,pearl,dark))}
    <path d="M45 53Q50 60 55 53" stroke="#63374d" fill="none" stroke-width="3"/>`,
  autoGun:()=>`${base(teal,'#6bf3d3')}${panel(34,43,23,24,4,'#4e586a',dark,3)}
    ${panel(5,13,66,43,7,teal,dark,4)}${panel(12,19,50,5,2,'#52e3ca')}
    ${panel(52,19,32,33,5,pearl,dark,3)}${panel(68,23,27,25,4,'#475573',dark,3)}
    ${panel(81,26,12,18,3,dark)}${lamp(12,42,17,gold)}`,
  cannon:()=>`${base('#702775','#ff54ef')}
    ${panel(11,21,43,44,9,'#be225d',dark,4)}${panel(18,28,29,25,5,'#ff4479')}
    ${row(2,i=>`<g transform="translate(${16-i*13} ${i*20-10}) rotate(-8 50 44)">
      ${panel(23,31,53,24,6,'#4e4563',dark,4)}${panel(30,30,10,25,3,shade)}
      ${panel(58,29,13,27,3,gold)}${panel(72,29,11,27,3,'#251d37','#9380ab',3)}</g>`)}
    ${panel(10,39,35,29,6,'#ff9b24',dark,3)}${lamp(17,46,21)}`,
  airlock:()=>`${panel(3,14,94,71,10,pearl,dark,4)}
    ${panel(10,23,59,53,6,'#153f56',teal,4)}${panel(15,28,48,42,4,dark,cyan)}
    <path d="M16 68L29 55H61V68Z" fill="#588997"/><path d="M23 39H28M41 49H44M53 33H57" stroke="white" stroke-width="3"/>
    ${panel(74,38,18,22,6,'#ff3737','#cb693b',3)}<path d="M78 49L83 43 88 49ZM78 53H88" fill="white" stroke="white" stroke-width="2"/>`,
  terminal:()=>`${panel(6,11,88,68,7,pearl,dark,4)}${panel(12,17,76,54,4,teal,dark,2)}${orb}
    ${panel(68,35,12,4,1,cyan)}${panel(68,43,12,4,1,cyan)}
    ${panel(12,65,76,20,5,shade,dark,3)}${row(4,i=>panel(20+i*11,70,8,7,2,gold))}
    ${panel(67,63,11,11,5,'#ff3e37',dark)}`,
};

export type GuideIcon = GameIcon | keyof typeof illustrations | 'young';

export function guideArt(name: GuideIcon) {
  const drawing = name in illustrations
    ? `<svg aria-hidden="true" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round">${illustrations[name as keyof typeof illustrations]()}</svg>`
    : icon(name==='young'?'pumpkin':name as GameIcon);
  return `<span class="guide-art art-${name}">${drawing}</span>`;
}
