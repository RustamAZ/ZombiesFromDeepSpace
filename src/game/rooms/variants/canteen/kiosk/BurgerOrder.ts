import { canteenConfig, type Ingredient } from '../config';

export const fillings=canteenConfig.kiosk.fillings;
export type Filling=typeof fillings[number];

// The display reads left to right in assembly order, from crown to heel.
export function burgerOrder(saved?:readonly string[]):Filling[] {
  if(saved?.length===fillings.length && fillings.every(kind=>saved.includes(kind)))return [...saved] as Filling[];
  const result:Filling[]=[...fillings];
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

// A forgotten layer costs one coin without shifting the rest of the recipe out of alignment.
export function salePrice(order:readonly Filling[],burger:readonly Ingredient[]) {
  if(burger[0]!=='Crown' || burger.at(-1)!=='Heel')return 0;
  const costs=Array.from({length:order.length+1},(_,i)=>i);
  for(let i=1;i<burger.length-1;i++){
    let diagonal=costs[0];
    costs[0]=i;
    for(let j=1;j<=order.length;j++){
      const before=costs[j];
      costs[j]=Math.min(before+1,costs[j-1]+1,diagonal+Number(burger[i]!==order[j-1]));
      diagonal=before;
    }
  }
  const {coinsPerLayer,penaltyCoins}=canteenConfig.kiosk;
  return Math.max(0,order.length*coinsPerLayer-costs[order.length]*penaltyCoins);
}
