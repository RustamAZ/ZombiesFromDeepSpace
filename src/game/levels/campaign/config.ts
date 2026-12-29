import type { LevelDefinition } from '../LevelDefinition';
import { reactorShip } from '../reactorShip';
import { arcadeConfig } from '../../rooms/variants/arcade/config';
import { canteenConfig } from '../../rooms/variants/canteen/config';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import { greenhouseConfig } from '../../rooms/variants/greenhouse/config';
import { cryoConfig } from '../../rooms/variants/cryoStorage/config';
import type { Campaign } from '../../systems/run/Campaign';
import type { ShipState } from '../../data/profile/RunCheckpoint';
import { buildingConfig } from '../../systems/building/config';
import { cubeTurretConfig } from '../../entities/turrets/variants/cubeTurret/config';
import { RoomLayout } from '../layout/RoomLayout';

// New runs only. Zero-based reactor pad indices, before any modules are installed.
export const campaignStart = { coins:10, turretPads:[3] as readonly number[] } as const;
const startingCoins = import.meta.env.DEV ? 100 : campaignStart.coins;

export const shipModules={arcade:arcadeConfig,canteen:canteenConfig,ammoStorage:storageConfig,
  greenhouse:greenhouseConfig,cryoStorage:cryoConfig};

export function campaignLevel(campaign:Campaign):LevelDefinition {
  const ship=reactorShip(campaign.modules.map(kind=>({id:kind,module:shipModules[kind]})));
  const saved=campaign.savedShip;
  const level={...ship, id:'campaign' as const, campaign, waves:[]};
  if(saved?.turrets.length)alignReactorTurrets(saved,new RoomLayout(level));
  return { ...level,
    startingCoins:saved?.wallet.coins ?? startingCoins,
    turrets:saved?.turrets.map((t,i)=>({id:'saved-'+i,position:t.position,level:t.level})) ?? ship.turrets.filter((_,i)=>campaignStart.turretPads.includes(i))
  };
}

// Old runs allowed six free-grid towers. Keep upgrades first and refund any excess.
function alignReactorTurrets(saved:ShipState,layout:RoomLayout){
  const free=[...layout.level.rooms.core.turretPads!.positions];
  const reactor=saved.turrets.filter(({position:[x,,z]})=>layout.contains('core',{x,z}));
  const excess=new Set<ShipState['turrets'][number]>();
  for(const turret of reactor.sort((a,b)=>b.level-a.level || b.hp-a.hp)){
    if(!free.length){
      excess.add(turret);
      saved.wallet.coins+=buildingConfig.price+cubeTurretConfig.levels.slice(1,turret.level).reduce((sum,l)=>sum+l.cost,0);
      continue;
    }
    const [x,,z]=turret.position;
    const distance=(pad:typeof free[number])=>(pad[0]-x)**2+(pad[2]-z)**2;
    const nearest=free.reduce((a,b)=>distance(a)<=distance(b)?a:b);
    turret.position=[...nearest];
    free.splice(free.indexOf(nearest),1);
  }
  if(excess.size)saved.turrets=saved.turrets.filter(t=>!excess.has(t));
}
