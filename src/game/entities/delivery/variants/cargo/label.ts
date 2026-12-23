import type { CargoType } from '../../../../systems/quests/config';
import type { CargoGeometry } from './CargoGeometry';

const badges:Record<CargoType,{palette:string[],rows:string[]}>={
  potato:{
    palette:['#6a361d','#c47a25','#f7af3e','#ffda65'],
    rows:[
      '.......1111..',
      '.....1133331.',
      '...1133444331',
      '..13443332331',
      '.134333333331',
      '1343323333321',
      '133333332221.',
      '12333332211..',
      '122332211....',
      '.112221......',
      '...111.......'
    ]
  },
  tomato:{
    palette:['#831e20','#c02622','#ff4829','#ff9164','#498111','#97c922'],
    rows:[
      '......55.....',
      '...55.66.55..',
      '...56666665..',
      '..1135665311.',
      '.133335333331',
      '1344333333331',
      '1343333333321',
      '1333333333321',
      '.13233333221.',
      '..122222221..',
      '...1111111...'
    ]
  },
  cabbage:{
    palette:['#3f771b','#70aa21','#a7d832','#d6f05b'],
    rows:[
      '.....11111...',
      '...11233321..',
      '..1233444321.',
      '.122334433221',
      '1234233323241',
      '1233423223421',
      '1233342233221',
      '.12334233221.',
      '.1223423221..',
      '..12242211...',
      '...11111.....'
    ]
  },
  steak:{
    palette:['#642936','#bf4035','#ec5944','#ffb18b'],
    rows:[
      '.......1111..',
      '.....1144441.',
      '....144333341',
      '...1433223341',
      '..14333442341',
      '.143333344341',
      '1433333333411',
      '1433333444121',
      '144444412221.',
      '.1122222111..',
      '...11111.....'
    ]
  }
};

// Front and rear plates use flat strips of vertex color, with no external texture.
export function drawLabel(g:CargoGeometry,type:CargoType){
  g.box('#614346',0,8.36,-11.72,15.46,8.48,1.15,.42);
  g.box('#ffdaa1',0,8.46,-12.29,14.8,8.3,.57,.23);
  const {palette,rows}=badges[type];
  const unit=.64;
  rows.forEach((row,y)=>{
    for(let i=0;i<row.length;){
      const start=i, digit=row[i++];
      while(row[i]===digit)i++;
      if(digit!=='.')g.pixelRow(palette[Number(digit)-1],(start+i-row.length)*unit/2,
        8.46+(5-y)*unit,-12.6,(i-start)*unit,unit);
    }
  });
}
