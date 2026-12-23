import { economyConfig } from './config';

export class CoinDrops {
  private percent:number=economyConfig.fallbackDropPercent;
  coins=0;

  constructor(private readonly random:()=>number=Math.random){}

  begin(percent:number){
    this.coins=0;
    this.percent=percent;
  }

  defeat(elite:boolean){
    const percent=elite ? economyConfig.eliteDropPercent : this.percent;
    if(percent<100 && this.random()>=percent/100)return false;
    this.coins+=economyConfig.coinsPerZombie;
    return true;
  }
}
