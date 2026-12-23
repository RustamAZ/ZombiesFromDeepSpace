import type { Attack, AttackKind } from '../../systems/contracts/config';
import type { EconomyRole } from '../../systems/economy/config';

export function economyLabel(role:EconomyRole,ru:boolean){
  return (ru ? {farm:'Фарм',normal:'Обычная',challenge:'Испытание',module:'Новый модуль',lethal:'Высокий риск',diamond:'Алмаз'}
    : {farm:'Farm',normal:'Standard',challenge:'Challenge',module:'New module',lethal:'High risk',diamond:'Diamond'})[role];
}

const names:Record<AttackKind,[string,string]>={
  horde:['Орда','Horde'],chefs:['Зомби и повара','Zombies and chefs'],mixed:['Смешанные волны','Mixed waves'],
  flyers:['Летуны','Flyers'],tanks:['Танки','Tanks'],siege:['Осада','Siege'],blitz:['Блиц','Blitz'],
  survival:['На время','Timed survival'],elites:['Только боссы','Bosses only']
};

export function attackLabel(attack:Attack,ru:boolean){
  return names[attack.type][ru?0:1];
}
export function threatLabel(attack:Attack,ru:boolean){
  return attack.danger==='diamond' ? (ru?'◆ Алмаз':'◆ Diamond') : '☠'.repeat(attack.danger);
}
