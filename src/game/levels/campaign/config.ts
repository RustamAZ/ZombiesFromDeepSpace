import type { LevelDefinition } from '../LevelDefinition';
import { reactorShip } from '../reactorShip';
import { arcadeConfig } from '../../rooms/variants/arcade/config';
import { canteenConfig } from '../../rooms/variants/canteen/config';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import { greenhouseConfig } from '../../rooms/variants/greenhouse/config';
import { cryoConfig } from '../../rooms/variants/cryoStorage/config';
import type { Campaign } from '../../systems/run/Campaign';

const modules={arcade:arcadeConfig,canteen:canteenConfig,ammoStorage:storageConfig,
  greenhouse:greenhouseConfig,cryoStorage:cryoConfig};

export function campaignLevel(campaign:Campaign):LevelDefinition {
  const ship=reactorShip(campaign.modules.map(kind=>({id:kind,module:modules[kind]})));
  const saved=campaign.savedShip;
  return { ...ship, id:'campaign', campaign, waves:[],
    startingCoins:saved?.wallet.coins ?? ship.startingCoins,
    turrets:saved ? saved.turrets.map((t,i)=>({id:'saved-'+i,position:t.position,level:t.level})) : ship.turrets
  };
}
