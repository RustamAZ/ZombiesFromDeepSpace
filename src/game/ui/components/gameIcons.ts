import { shipIcons } from './shipIcons';

// 64-unit silhouettes keep a consistent outline from compact HUD counters to equipment slots.
const artwork={
  openDoor:`
    <path d="M5 57V13L13 5H51L59 13V57Z" fill="#49839f"/>
    <path d="M13 57V17L17 13H47L51 17V57Z" fill="#122d46"/>
    <path d="M14 15L37 8V56L14 60Z" fill="#8dfaff"/>
    <path d="M20 21L31 18V29L20 31Z" fill="#357292"/>
    <circle cx="30" cy="39" r="3" fill="#ffb535"/>
    <path d="M40 32H49V25L62 36L49 47V40H40Z" fill="#fff7dc"/>`,
  wrench:`
    <path d="M58 14L47 24 40 22 38 15 48 5Q25 1 26 26L6 45Q0 53 9 59Q15 63 21 56L40 36Q62 38 58 14Z" fill="#dae9fb"/>
    <path d="M12 48L30 30 36 36 18 54Z" fill="#ffad2f" stroke="none"/>
    <circle cx="14" cy="51" r="4" fill="#35405c"/>
    <path d="M31 19Q32 12 38 10" stroke="white" fill="none"/>`,
  upgrade:`
    <path d="M6 45L32 29 58 45V58L32 44 6 58Z" fill="#ff9526"/>
    <path d="M6 23L32 5 58 23V39L32 23 6 39Z" fill="#ffe663"/>
    <path d="M12 24L32 11 52 24" fill="none" stroke="#fffadf"/>`,
  cart:`
    <path d="M5 9H13L22 44H51" fill="none" stroke-width="9"/>
    <path d="M5 9H13L22 44H51" fill="none" stroke="#fff5df" stroke-width="4"/>
    <path d="M15 16H60L53 37H21Z" fill="#ffce39"/>
    <path d="M28 22L30 31M38 22V31M49 22L47 31" stroke="#ac5719"/>
    <circle cx="25" cy="53" r="6" fill="#fff5df"/><circle cx="48" cy="53" r="6" fill="#fff5df"/>`,
  lift:`
    <path d="M8 32L32 7 56 32H42V44H22V32Z" fill="#8bfffa"/>
    <path d="M7 43H16V50H48V43H57V59H7Z" fill="#e1faff"/>`,
  seat:`
    <path d="M14 7H45L49 12 44 39H17L11 12Z" fill="#60dafa"/>
    <path d="M19 18H42L40 31H21Z" fill="#2c759b"/>
    <path d="M16 35H48L55 47 49 53H13L8 47Z" fill="#b9ffff"/>
    <path d="M4 31H13L18 47H8ZM60 31H51L46 47H56Z" fill="#ffae32"/>
    <path d="M25 53H39V59H25Z" fill="#a2c6e4"/>`,
  cartridge:`
    <g transform="rotate(36 32 32)" stroke-width="4">
      <path d="M21 27V22Q21 10 32 3Q43 10 43 22V27Z" fill="#ff8035"/>
      <path d="M26 20Q26 15 31 10" stroke="#ffe0a2" stroke-width="3" fill="none"/>
      <rect x="18" y="24" width="28" height="31" rx="3" fill="#ffbd36"/>
      <path d="M24 29V47" stroke="#fff4af"/>
      <path d="M40 29V48" stroke="#e77b21"/>
      <rect x="16" y="51" width="32" height="9" rx="3" fill="#ffdc67"/>
    </g>`,
  skull:`
    <path d="M32 4C14 4 5 15 5 30Q5 43 17 46V54L22 59H42L47 54V46Q59 43 59 30C59 15 50 4 32 4Z" fill="#c3b9dd"/>
    <path d="M32 6Q10 6 8 27Q7 39 19 41L21 50H43L45 41Q54 39 55 27Q52 6 32 6Z" fill="#fff5e3" stroke="none"/>
    <path d="M16 17Q21 11 30 11" stroke="#fff" stroke-width="5" fill="none"/>
    <g fill="#321b39" stroke="none">
      <circle cx="20" cy="31" r="8"/><circle cx="44" cy="31" r="8"/>
      <path d="M32 36L37 44H27Z"/>
    </g>
    <path d="M27 58V51M37 58V51"/>`,
  assistant:`
    <path d="M33 17L39 6" stroke-width="6"/>
    <path d="M33 17L39 6" stroke="#fff1d9" stroke-width="2.5"/>
    <circle cx="40" cy="6" r="5" fill="#ff9d26" stroke-width="2"/>
    <rect x="1.5" y="29" width="61" height="19" rx="6" fill="#ff9126" stroke-width="2.5"/>
    <rect x="6" y="13" width="52" height="48" rx="21" fill="#97aeb6" stroke-width="3"/>
    <g stroke="none">
      <circle cx="39" cy="4.5" r="2" fill="#fff5ac"/>
      <path d="M4 35V40M60 35V40" stroke="#ffda59" stroke-width="2"/>
      <rect x="7" y="14" width="50" height="42" rx="19" fill="var(--ceramic,#78edfc)"/>
      <path d="M14 24Q20 15 33 17" stroke="white" fill="none"/>
      <rect x="11" y="21" width="42" height="31" rx="13" fill="#102c40" stroke="#376077" stroke-width="2"/>
      <path d="M13 38V34Q13 23 25 23H40L17 44Z" fill="#23506a"/>
      <g class="gc-eyes" fill="#66ffff">
        <rect x="19" y="29" width="6" height="10" rx="3"/>
        <rect x="39" y="29" width="6" height="10" rx="3"/>
        <path d="M22 31V33M42 31V33" stroke="white" stroke-width="2"/>
      </g>
      <path d="M18 42H21M43 42H46" stroke="#ffab51" stroke-width="2.5"/>
      <path class="gc-smile" d="M26 40Q32 47 38 40Q32 56 26 40" fill="#76ffff" stroke="#76ffff" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <path d="M26 56H38L36 59H28Z" fill="#367483"/>
      <g class="gc-arm" display="none" stroke="#102c40" stroke-width="2.2" fill="#fff1d9">
        <path d="M50 54L62 47L64 32" stroke-width="8" fill="none"/>
        <path d="M50 54L62 47L64 32" stroke="#8ac4c8" stroke-width="4" fill="none"/>
        <circle cx="62" cy="47" r="4" fill="#ffad38"/>
        <path d="M58 31L53 24Q52 19 57 21L59 23V13Q61 9 63 13V19L65 11Q69 9 69 14L68 20L71 15Q75 14 74 19L71 28L67 33Z"/>
        <rect x="57" y="30" width="13" height="6" rx="2" fill="#ff9d26"/>
      </g>
    </g>`,
  ammoSoda:can('#79ed3a','#299933','<path fill="#fffdb1" d="M34 14L19 37H30L26 52 46 27H34L39 14Z"/>'),
  orangeSoda:can('#ffae19','#f15b13','<path d="M17 33A15 15 0 0 0 47 33ZM32 33V48M32 33L21 43M32 33L43 43" stroke="#fff9b4" stroke-width="3" fill="#ffb434"/><path d="M31 30Q17 30 20 20Q30 19 31 30M33 25Q32 15 43 15Q45 24 33 25" fill="#fffbaf"/>'),
  cola:can('#ff4263','#ae123d','<path d="M31 47Q13 35 18 26Q24 18 32 27Q39 18 46 26Q51 35 31 47Z" fill="#fff5ed"/>'),
  frostCola:`
    <path d="M24 8H40V17Q50 25 50 32V53L44 59H20L14 53V32Q14 25 24 17Z" fill="#1e87ef"/>
    <path d="M18 53V32Q18 25 28 18V10H34V19L42 26 33 55Z" fill="#28deff" stroke="none"/>
    <rect x="21" y="4" width="22" height="10" rx="3" fill="#6debff"/>
    <path d="M22 8H38" stroke="#f4ffff"/>
    <rect x="14" y="29" width="36" height="22" rx="5" fill="#135acc" stroke="#41dcff" stroke-width="2"/>
    <path d="M22 34L28 40 22 46M34 34L40 40 34 46" stroke="#fff" stroke-width="5" fill="none"/>`,
  frost:`<g stroke="#c6fcff" stroke-width="4.8">
    ${[0,60,120,180,240,300].map(angle=>`<path d="M32 32V5M23 10L32 18 41 10" fill="none" transform="rotate(${angle} 32 32)"/>`).join('')}
    <path d="M32 23L40 27V37L32 41 24 37V27Z" fill="#57dbff"/>
  </g>`,
  turret:`<g stroke="none" fill="currentColor">
    <path d="M10 10H38L43 15V31L38 36H10L5 31V15Z"/>
    <path d="M42 17H57V28H42ZM54 15H61V30H54Z"/>
    <path d="M18 36H34V46H18ZM10 45H42L48 51V56H4V51Z"/>
    <path d="M10 10H38L42 15H6ZM9 46H43L46 49H6Z" fill="#fff" opacity=".34"/>
    <path d="M5 28H43V31L38 36H10L5 31ZM18 36H34V40H18ZM4 53H48V56H4Z" fill="#081639" opacity=".32"/>
  </g>`,
  lock:`<path d="M19 30V21a13 13 0 0 1 26 0V30" stroke="currentColor" stroke-width="7" fill="none"/>
    <rect x="11" y="25" width="42" height="32" rx="6" fill="currentColor" stroke="none"/>
    <path d="M30 43a5 5 0 1 1 4 0L36 50H28Z" fill="#191c37" stroke="none"/>`,
  heart:`
    <path d="M32 57C22 50 4 38 4 22Q4 7 19 7Q28 7 32 15Q37 7 45 7Q60 7 60 22C60 37 42 51 32 57Z" fill="#c11e48"/>
    <path d="M32 49Q8 33 8 21Q8 10 19 10Q27 10 32 20Q38 10 45 10Q56 10 56 21Q56 33 32 49" stroke="none" fill="#ff4358"/>
    <path d="M10 26Q8 12 20 12Q26 12 32 21Q39 9 49 13L54 21Q32 17 10 26" fill="#ff7580" stroke="none"/>
    <path d="M14 20Q15 15 21 15M44 14L47 15" stroke="#fff1d2" stroke-width="5"/>`,
  core:`
    <path d="M32 3L58 17V47L32 61 6 47V17Z" fill="#1d778d"/>
    <path d="M32 6L54 18 32 31 10 18Z" fill="#9dffff"/>
    <path d="M10 18L32 31V56L10 44Z" fill="#19ddd3"/>
    <path d="M54 18L32 31V56L54 44Z" fill="#1085cd"/>
    <path d="M16 28L25 33V43L16 38ZM39 33L48 28V38L39 43Z" stroke="none" fill="#dcffff"/>`,
  coin:`
    <circle cx="32" cy="33" r="28" fill="#d87922"/><circle cx="32" cy="29" r="25" fill="#ffce39" stroke="#ffe590"/>
    <circle cx="32" cy="29" r="18" stroke="#dc7c16" fill="#ffad15"/>
    <path d="M32 14L43 28 32 43 21 28Z" stroke="none" fill="#fff292"/>
    <path d="M13 21Q15 14 25 10" stroke="white" fill="none" stroke-width="5"/>`,
  star:`<path d="M32 4L41 21 60 24 46 38 49 58 32 49 15 58 18 38 4 24 23 21Z" fill="#7e6bf1"/>
    <path d="M32 10L39 25 54 27 32 33 10 27 25 25Z" stroke="none" fill="#ffd7ff"/>
    <path d="M32 32L32 45 20 51 23 37Z" stroke="none" fill="#c59aff"/>`,
  gear:`<path d="M25 4H39L41 11 47 14 54 12 61 24 55 29V35L61 40 54 52 47 50 41 53 39 60H25L23 53 17 50 10 52 3 40 9 35V29L3 24 10 12 17 14 23 11Z" fill="#fff2d6"/>
    <circle cx="32" cy="32" r="12" fill="#3baabd"/><circle cx="32" cy="32" r="6" fill="#15304b" stroke="none"/>`,
  exit:`<path d="M30 7H10V57H30" fill="none" stroke="#fff4dd" stroke-width="8"/><path d="M25 25H40V13L61 32 40 51V39H25Z" fill="#ffae32"/>`,
  close:`<path d="M15 15L49 49M15 49L49 15" stroke="#fffbec" stroke-width="10"/>`,
  blaster:`<g transform="rotate(-32 32 32)">
    <path d="M13 26H30L26 52 9 53Z" fill="#d96532"/><path d="M14 36H24L21 48H11" fill="#35405c"/>
    <rect x="36" y="16" width="23" height="21" rx="4" fill="#eb7735"/>
    <path d="M52 15H60V38H52Z" fill="#596681"/>
    <path d="M5 18L13 12H40L46 18V35H10L5 30Z" fill="#fff2ce"/>
    <path d="M6 24V18L13 12H40L46 18V23H20L16 28H5Z" fill="#1fbcb7"/>
    <path d="M13 16H37" stroke="#7cfaff"/><path d="M26 29H37" stroke="#296583" stroke-width="6"/><path d="M25 29H38" stroke="#58ffff"/></g>`,
  hammer:`<g transform="rotate(39 32 32)">
    <rect x="25" y="18" width="14" height="42" rx="4" fill="#ff9726"/>
    <path d="M26 35H38V51H26Z" fill="#36506b"/><path d="M27 41H37M27 46H37" stroke="#58b9cb"/>
    <path d="M8 9H54L60 15V27L55 32H9L4 27V14Z" fill="#98a4ba"/>
    <path d="M9 10H54L58 16H6Z" fill="#fff5df" stroke="none"/>
    <path d="M17 7H44V33H17Z" fill="#ff9429"/><path d="M21 12H39" stroke="#ffe780"/>
    <circle cx="31" cy="22" r="5" fill="#455069"/></g>`,
  vacuum:`<g transform="rotate(-34 32 32)">
    <path d="M14 28V18Q14 10 22 10H32Q40 10 40 24" fill="none" stroke-width="8"/><path d="M14 24V18Q14 10 22 10H32Q40 10 40 24" fill="none" stroke="#ff962d" stroke-width="4"/>
    <path d="M36 29H55V42H36Z" fill="#d4eff5"/><rect x="50" y="22" width="10" height="28" rx="3" fill="#ff9032"/>
    <rect x="6" y="20" width="35" height="31" rx="8" fill="#129690"/><path d="M10 25H36V32H10Z" fill="#44f6e2" stroke="none"/>
    <path d="M17 36H30V44H17Z" fill="#283853"/><path d="M20 40H26" stroke="#ffdc58"/></g>`,
  pumpkin:`
    <ellipse cx="32" cy="38" rx="29" ry="21" fill="#ba243b"/>
    <ellipse cx="32" cy="37" rx="22" ry="21" fill="#ff4835" stroke="#b62930"/>
    <ellipse cx="32" cy="38" rx="11" ry="20" fill="#ff4932" stroke="#d93530"/>
    <path d="M32 21Q26 4 42 5Q52 8 44 14" stroke-width="6" stroke="#a8d52c" fill="none"/>
    <path d="M31 19Q28 9 11 15L20 21 16 26 32 22 43 26 53 17Q39 10 31 19Z" fill="#aad92d"/>
    <path d="M12 36L29 32Q24 46 12 36ZM52 36L35 32Q40 46 52 36Z" fill="#fff5d5" stroke-width="2"/>
    <path d="M23 49Q32 43 41 48L37 53 35 47" fill="#fff8d9" stroke-width="2"/>`,
  burger:`
    <rect x="6" y="38" width="52" height="18" rx="8" fill="#ff9940"/>
    <rect x="4" y="31" width="56" height="14" rx="7" fill="#864029"/>
    <path d="M5 28H59V35H46L36 42 23 35H5Z" fill="#ffdd2b"/>
    <path d="M6 21H58L61 30Q57 36 50 31T37 31T23 31T10 31Q3 34 3 28Z" fill="#8cdc38"/>
    <path d="M5 24Q7 6 32 6Q57 6 59 24Z" fill="#ffb535"/>
    <path d="M17 17L20 15M29 12L32 13M37 18L40 17M47 15L49 17M26 19H27" stroke="#fff4be"/>`
};

export type GameIcon=keyof typeof artwork;

function can(body:string,shadow:string,mark:string){
  return `<g transform="rotate(12 32 32)">
    <path d="M17 6H47V10L52 17V52L47 59H17L12 52V17L17 10Z" fill="${shadow}"/>
    <path d="M16 49V18L21 9H43L46 17V48L41 54H20Z" fill="${body}" stroke="none"/>
    <path d="M20 20V28" stroke="white" opacity=".55"/>
    <path d="M18 6H46M18 57H46" stroke="#fff6de" stroke-width="5"/>
    <g stroke="none">${mark}</g>
  </g>`;
}

export function icon(name:GameIcon){
  const alternate=name in shipIcons?shipIcons[name as keyof typeof shipIcons]:null;
  const content=alternate
    ?`<g class="classic-art">${artwork[name]}</g><g class="ship-art" stroke="none">${alternate}</g>`
    :artwork[name];
  return `<svg class="game-icon" viewBox="0 0 64 64" aria-hidden="true" stroke="#122238" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`;
}
