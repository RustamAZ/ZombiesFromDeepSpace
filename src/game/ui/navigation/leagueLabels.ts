import type { League } from '../../systems/contracts/config';

export function leagueLabel(league:League,ru:boolean){
  return (ru ? {wood:'Дерево',silver:'Серебро',gold:'Золото',diamond:'Алмаз'}
    : {wood:'Wood',silver:'Silver',gold:'Gold',diamond:'Diamond'})[league];
}
