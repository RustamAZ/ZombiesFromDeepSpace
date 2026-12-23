import type {InfoRoom} from '../../entities/infoTerminal/InfoTerminals';

type Guide={orbit:string; tactics:string; action:string; extra:string};
export const moduleGuide:Record<'ru'|'en',Record<InfoRoom,Guide>>={
  ru:{
    core:{
      orbit:'',
      tactics:'Защищай ядро в центре зала. Если оно разрушено, забег завершится.',
      action:'Купи комплект и поставь турель на одну из четырёх площадок. Приноси ящики с патронами и ремонтируй двери молотком.',
      extra:'Между волнами собирай обломки пылесосом, выгружай в шлюз и нажимай «Сброс». Маршрут выбирай на компьютере за ядром.'
    },
    ammoStorage:{
      orbit:'На орбите дрейфует заброшенный военный склад с конвейером боеприпасов.',
      tactics:'Зомби поднимаются по двум пандусам. Одна турель уже установлена, рядом есть место для второй. Пока работает конвейер, патроны в них не заканчиваются.',
      action:'Купи баррикады на верстаке. Перекрой пандусы и закрой пульт конвейера. Если его сломают, почини молотком.',
      extra:'Зелёная газировка увеличивает запас патронов турелей и ящиков по всему кораблю.'
    },
    greenhouse:{
      orbit:'На орбите осталась заброшенная исследовательская теплица. Внутри ещё что-то растёт.',
      tactics:'На шести грядках растут взрывные тыквы. Защити посадки четырьмя турелями.',
      action:'Сорви спелую тыкву, выбери её в инвентаре и брось в толпу. Новая вырастет сама. Взрослые плоды взрываются и при разрушении грядки.',
      extra:'Восстанови разбитые грядки за монеты. Апельсиновый лимонад усиливает твой урон.'
    },
    cryoStorage:{
      orbit:'На орбите обнаружен заброшенный промышленный холодильник с генератором холода.',
      tactics:'Во время атаки генератор замедляет и замораживает зомби. Поставь четыре турели и стреляй по обледеневшим целям.',
      action:'Мороз вредит и тебе. Заранее пополни боезапас. Если генератор сломают, враги оттают. Между волнами почини его молотком.',
      extra:'Синяя газировка увеличивает скорость бега.'
    },
    canteen:{
      orbit:'На орбите висит заброшенная столовая торгового флота с окном выдачи заказов.',
      tactics:'Стойки заставляют пеших зомби идти змейкой. Четыре турели стреляют поверх прилавков. Следи за летунами!',
      action:'Между атаками начни с булочки, добавь начинку и накрой второй булочкой. Съешь бургер для лечения или продай в окне выдачи по заказу.',
      extra:'Красная кола повышает максимальный запас здоровья.'
    },
    arcade:{
      orbit:'На орбите дрейфует заброшенный развлекательный модуль с боевой кабиной.',
      tactics:'Займи центральную пушку и прикрывай две автоматические турели. Следи за прочностью кабины.',
      action:'Стреляй очередями. В паузах энергия восстанавливается. Если опустошить шкалу, пушка перегреется.',
      extra:'Между атаками попробуй вытащить игрушку из автомата и отнеси её на полку для трофеев.'
    }
  },
  en:{
    core:{
      orbit:'',
      tactics:'Defend the central reactor. Losing the core ends your run.',
      action:'Buy kits and place turrets on the four pads. Deliver ammo boxes and repair doors with the hammer.',
      extra:'Between waves, vacuum debris, unload it into the airlock and press Eject. Plot a course at the console behind the core.'
    },
    ammoStorage:{
      orbit:'An abandoned military depot with an ammo conveyor drifts in orbit.',
      tactics:'Zombies climb two ramps. One turret comes installed with room for a second. The working conveyor supplies both with unlimited ammo.',
      action:'Buy barricades at the workbench to block the ramps and shield the controller. Repair the conveyor with your hammer.',
      extra:'Green soda increases turret and ammo box capacity across the ship.'
    },
    greenhouse:{
      orbit:'An abandoned research greenhouse circles the planet. Something is still growing inside.',
      tactics:'Six beds grow explosive pumpkins. Defend them with four turrets.',
      action:'Pick a ripe pumpkin, select it and throw it into a crowd. It grows back. Grown fruit also explodes if its bed breaks.',
      extra:'Replant broken beds for coins. Orange soda boosts your damage.'
    },
    cryoStorage:{
      orbit:'An abandoned industrial freezer with a cryogenic generator is in orbit.',
      tactics:'During attacks the generator slows and freezes zombies. Place four turrets and shoot frozen targets.',
      action:'The cold hurts you too. Reload in advance. If the generator breaks, enemies thaw. Repair it with your hammer between waves.',
      extra:'Blue soda boosts running speed.'
    },
    canteen:{
      orbit:'An abandoned merchant fleet canteen with a takeaway window drifts in orbit.',
      tactics:'Walkers zigzag around counters. Four turrets can shoot over them. Watch for flyers!',
      action:'Between attacks, take a bun, add fillings and top with another bun. Eat your burger to heal or fill an order at the window for coins.',
      extra:'Red cola increases maximum health.'
    },
    arcade:{
      orbit:'An abandoned entertainment module with a gunner seat drifts in orbit.',
      tactics:'Take the central cannon and cover the two automatic turrets. Watch the cockpit health bar.',
      action:'Fire in bursts. Energy recharges between bursts. Emptying the bar overheats your gun.',
      extra:'Between attacks, grab a plush toy from the claw machine and place it in the trophy case.'
    }
  }
};
