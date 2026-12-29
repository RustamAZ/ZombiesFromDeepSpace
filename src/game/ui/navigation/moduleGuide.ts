import type {InfoRoom} from '../../entities/infoTerminal/InfoTerminals';

export const moduleGuide:Record<'ru'|'en',Record<InfoRoom,{orbit:string}>>={
  ru:{
    core:{orbit:''},
    ammoStorage:{orbit:'На орбите дрейфует заброшенный военный склад с конвейером боеприпасов.'},
    greenhouse:{orbit:'На орбите осталась заброшенная исследовательская теплица. Внутри ещё что-то растёт.'},
    cryoStorage:{orbit:'На орбите обнаружен заброшенный промышленный холодильник с генератором холода.'},
    canteen:{orbit:'На орбите висит заброшенная столовая торгового флота с окном выдачи заказов.'},
    arcade:{orbit:'На орбите дрейфует заброшенный развлекательный модуль с боевой кабиной.'}
  },
  en:{
    core:{orbit:''},
    ammoStorage:{orbit:'An abandoned military depot with an ammo conveyor drifts in orbit.'},
    greenhouse:{orbit:'An abandoned research greenhouse circles the planet. Something is still growing inside.'},
    cryoStorage:{orbit:'An abandoned industrial freezer with a cryogenic generator is in orbit.'},
    canteen:{orbit:'An abandoned merchant fleet canteen with a takeaway window drifts in orbit.'},
    arcade:{orbit:'An abandoned entertainment module with a gunner seat drifts in orbit.'}
  }
};
