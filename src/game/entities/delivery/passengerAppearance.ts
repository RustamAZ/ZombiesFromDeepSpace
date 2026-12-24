const heads = [
  { style:'pilot',hair:'#339ac5',shade:'#23577f',skin:'#ffc18a',helmet:true },
  { style:'ponytail',hair:'#6e353c',shade:'#47202c',skin:'#ffba82',helmet:false },
  { style:'star',hair:'#ef5074',shade:'#a02c57',skin:'#ffbf94',helmet:true }
] as const;

const skins=[
  {body:'#eb4149',shadow:'#b72846',light:'#ff7862',spot:'#922655'},
  {body:'#288de8',shadow:'#2a52b8',light:'#55d0ff',spot:'#5739aa'},
  {body:'#b2d62f',shadow:'#7aad21',light:'#e0f847',spot:'#ab449a'}
];

export const astronautHead=(seed:number)=>heads[(seed>>>0)%heads.length];
export const snailSkin=(seed:number)=>skins[(seed>>>0)%skins.length];
