# Конфиги Кубоцеха

Для расчёта баланса используй [PARAMS.json](PARAMS.json) и [описание комнат и эффектов](ROOMS.md). Команда `npm run export:params` перезаписывает JSON из конфигов кампании, `npm run check:params` проверяет совпадение без записи.

Пути указаны от корня проекта. Для сравнения баланса запускай новый забег. В сохранённой системе награды уже рассчитаны. На дев-стенде локальные правки волн могут перекрывать базовые значения (`kubotseh-sandbox-waves-v1`).

В прогнозе экономики `paidAmmoPercent` задаёт долю платных выстрелов, `repairCoins` — оценку расходов на ремонт. Оба параметра влияют на расчёт награды. Фактические траты зависят от действий игрока.

## Платформа

- [src/game/platform/yandex/config.ts](src/game/platform/yandex/config.ts) — SDK Яндекс Игр, таблица опыта и синхронизация сохранений.

## Заброшенные модули

- [src/game/systems/moduleRecovery/config.ts](src/game/systems/moduleRecovery/config.ts) — Варианты зачистки, число врагов и куч мусора, порог уборки.
- [src/game/entities/infoTerminal/config.ts](src/game/entities/infoTerminal/config.ts) — Размещение стендов, дистанция взаимодействия и индикатор двери.

## Доставка

- [src/game/systems/quests/config.ts](src/game/systems/quests/config.ts) — Шансы сигнала, пассажира-улитки, заражения партии и зомби в бочке, веса заданий, груз, переходы, награды, HP, доля атак.
- [src/game/entities/delivery/variants/barrel/visualConfig.ts](src/game/entities/delivery/variants/barrel/visualConfig.ts) — Размер бочки, перенос, анимация разрыва и прыжка.
- [src/game/entities/delivery/config.ts](src/game/entities/delivery/config.ts) — Размеры груза, перенос, маршрут и скорость космонавта и улитки.
- [src/game/entities/pets/config.ts](src/game/entities/pets/config.ts) — Выход из инкубатора, скорость прогулки и высота полёта питомцев.
- [src/game/entities/deliveryDock/config.ts](src/game/entities/deliveryDock/config.ts) — Шлюз, стыковка, расположение груза.

## Забег и экономика

- [src/game/levels/campaign/config.ts](src/game/levels/campaign/config.ts) — Старт кампании, деньги и турели.
- [src/game/systems/economy/config.ts](src/game/systems/economy/config.ts) — Дроп, опыт, перезарядка, целевая прибыль.
- [src/game/entities/coins/config.ts](src/game/entities/coins/config.ts) — Притяжение и подбор монет.
- [src/game/systems/economy/PlanetEconomy.ts](src/game/systems/economy/PlanetEconomy.ts) — Формулы прогноза и награды.

## Галактика и волны

- [src/game/systems/galaxy/config.ts](src/game/systems/galaxy/config.ts) — Планеты, маршруты, шанс комнаты и угрозы по размеру корабля.
- [src/game/systems/contracts/config.ts](src/game/systems/contracts/config.ts) — Угрозы, типы атак, сценарии волн, отсчёты, уборка, побеги и оценка ремонта.
- [src/game/systems/contracts/armies/config.ts](src/game/systems/contracts/armies/config.ts) — Варианты планет, предварительная угроза и настройки каждой волны.
- [src/game/systems/contracts/armies/patterns.ts](src/game/systems/contracts/armies/patterns.ts) — 28 схем высадки из [атласа](docs/ZOMBIE_ARMIES.md).
- [src/game/systems/waves/config.ts](src/game/systems/waves/config.ts) — Лимиты, интервалы высадки, лечение после волны.
- [src/game/entities/boardingShip/config.ts](src/game/entities/boardingShip/config.ts) — Подлёт, стыковка и высадка.
- [src/game/levels/waves/config.ts](src/game/levels/waves/config.ts) — Волны отдельных уровней и таймеры обороны.

## Враги

- [src/game/entities/enemies/config.ts](src/game/entities/enemies/config.ts) — Множители элиты и реакция на заморозку.
- [src/game/entities/enemies/targetingConfig.ts](src/game/entities/enemies/targetingConfig.ts) — Выбор цели, подход и дистанции.
- [src/game/entities/enemies/Zombie/config.ts](src/game/entities/enemies/Zombie/config.ts) — Обычный зомби и базовые параметры повара и танка.
- [src/game/entities/enemies/ChefZombie/config.ts](src/game/entities/enemies/ChefZombie/config.ts) — Повар и бросок помидора.
- [src/game/entities/enemies/FlyZombie/config.ts](src/game/entities/enemies/FlyZombie/config.ts) — Летун, полёт и плевки.
- [src/game/entities/enemies/TankZombie/config.ts](src/game/entities/enemies/TankZombie/config.ts) — Танк, щит и тяжёлый удар.
- [src/game/systems/navigation/config.ts](src/game/systems/navigation/config.ts) — Пути, обход и движение в толпе.

## Игрок и управление

- [src/game/entities/player/config.ts](src/game/entities/player/config.ts) — Здоровье, движение и камера.
- [src/game/entities/player/view/visualConfig.ts](src/game/entities/player/view/visualConfig.ts) — Поза скафандра, длина и высота шага.
- [src/game/entities/player/interactionHand/config.ts](src/game/entities/player/interactionHand/config.ts) — Рука и нажатие кнопок.
- [src/game/systems/input/config.ts](src/game/systems/input/config.ts) — Чувствительность и ввод.
- [src/game/systems/interaction/config.ts](src/game/systems/interaction/config.ts) — Зоны взаимодействия и сброс ящиков.
- [src/game/ui/mobile/config.ts](src/game/ui/mobile/config.ts) — Сенсорное управление.

## Оружие и инструменты

- [src/game/entities/weapons/config.ts](src/game/entities/weapons/config.ts) — Базовые параметры оружия.
- [src/game/entities/weapons/variants/cubeBlaster/config.ts](src/game/entities/weapons/variants/cubeBlaster/config.ts) — Бластер и темп стрельбы.
- [src/game/entities/weapons/variants/hammer/config.ts](src/game/entities/weapons/variants/hammer/config.ts) — Удар, дальность и ремонт.
- [src/game/entities/weapons/variants/vacuum/config.ts](src/game/entities/weapons/variants/vacuum/config.ts) — Всасывание мусора и индикаторы.
- [src/game/entities/projectiles/variants/cubeProjectile/config.ts](src/game/entities/projectiles/variants/cubeProjectile/config.ts) — Урон и полёт снарядов игрока и турелей.
- [src/game/entities/projectiles/variants/explosiveCubeProjectile/config.ts](src/game/entities/projectiles/variants/explosiveCubeProjectile/config.ts) — Взрывные снаряды и радиус поражения.

## Турели и снабжение

- [src/game/entities/turrets/variants/cubeTurret/config.ts](src/game/entities/turrets/variants/cubeTurret/config.ts) — Прочность, боезапас, стрельба и улучшения.
- [src/game/entities/turrets/variants/cubeTurret/visibilityConfig.ts](src/game/entities/turrets/variants/cubeTurret/visibilityConfig.ts) — Дальность отрисовки турелей.
- [src/game/systems/building/config.ts](src/game/systems/building/config.ts) — Цена, лимит и размещение турелей.
- [src/game/entities/constructionKit/config.ts](src/game/entities/constructionKit/config.ts) — Переносимый комплект турели.
- [src/game/entities/ammo/config.ts](src/game/entities/ammo/config.ts) — Цена ящика и количество патронов.
- [src/game/entities/barricades/config.ts](src/game/entities/barricades/config.ts) — Размеры и этапы разрушения баррикад.

## Корабль и комнаты

- [src/game/entities/core/config.ts](src/game/entities/core/config.ts) — Здоровье и размеры ядра.
- [src/game/entities/doors/config.ts](src/game/entities/doors/config.ts) — Автозакрытие, воксели и дальность ремонта.
- [src/game/entities/airlock/config.ts](src/game/entities/airlock/config.ts) — Мусорный шлюз и сброс.
- [src/game/entities/cleanup/config.ts](src/game/entities/cleanup/config.ts) — Дальность и время работы кнопки уборки.
- [src/game/entities/navigationComputer/config.ts](src/game/entities/navigationComputer/config.ts) — Бортовой компьютер и взаимодействие.
- [src/game/levels/layout/config.ts](src/game/levels/layout/config.ts) — Параметры реакторной по умолчанию.
- [src/game/levels/layout/workshopLayout.ts](src/game/levels/layout/workshopLayout.ts) — Размеры комнат, проходов и тоннелей.
- [src/game/levels/thirdLevel/reactorSockets.json](src/game/levels/thirdLevel/reactorSockets.json) — Точки установки в реакторной.
- [src/game/scenes/workshop/map/config.ts](src/game/scenes/workshop/map/config.ts) — Коллизии оборудования реакторной.
- [src/game/systems/rooms/config.ts](src/game/systems/rooms/config.ts) — Видимость комнат и выход из застревания.
- [src/game/rooms/variants/ammoStorage/config.ts](src/game/rooms/variants/ammoStorage/config.ts) — Склад, конвейер, цена и прочность баррикад.
- [src/game/rooms/variants/canteen/config.ts](src/game/rooms/variants/canteen/config.ts) — Столовая, бургер и заказы.
- [src/game/rooms/variants/greenhouse/config.ts](src/game/rooms/variants/greenhouse/config.ts) — Грядки, рост и взрыв тыкв.
- [src/game/rooms/variants/cryoStorage/config.ts](src/game/rooms/variants/cryoStorage/config.ts) — Генератор, заморозка и урон от холода.
- [src/game/rooms/variants/arcade/config.ts](src/game/rooms/variants/arcade/config.ts) — Пилотируемая пушка, перегрев и хваталка.

## Баффы

- [src/game/rooms/variants/ammoStorage/config.ts](src/game/rooms/variants/ammoStorage/config.ts) — `soda` — запас патронов.
- [src/game/rooms/variants/greenhouse/config.ts](src/game/rooms/variants/greenhouse/config.ts) — `soda` — урон игрока.
- [src/game/rooms/variants/cryoStorage/config.ts](src/game/rooms/variants/cryoStorage/config.ts) — `frostCola` — скорость игрока.
- [src/game/rooms/variants/canteen/config.ts](src/game/rooms/variants/canteen/config.ts) — `cola` — максимум здоровья.

## Обучение и режимы

- [src/game/levels/tutorial/config.ts](src/game/levels/tutorial/config.ts) — Карта обучения и стартовые объекты.
- [src/game/levels/tutorial/rules.ts](src/game/levels/tutorial/rules.ts) — Задания, выдача монет и учебная волна.
- [src/game/levels/sandbox/config.ts](src/game/levels/sandbox/config.ts) — Начальные условия дев-стенда.
- [src/game/levels/sandbox/editorConfig.ts](src/game/levels/sandbox/editorConfig.ts) — Ограничения редактора и параметры тестов.
- [src/game/levels/firstLevel/config.ts](src/game/levels/firstLevel/config.ts) — Реакторная с игровой.
- [src/game/levels/secondLevel/config.ts](src/game/levels/secondLevel/config.ts) — Реакторная с игровой и столовой.
- [src/game/levels/thirdLevel/config.ts](src/game/levels/thirdLevel/config.ts) — Полный корабль и стресс-тест.

## Физика и разрушение

- [src/game/scenes/workshop/config.ts](src/game/scenes/workshop/config.ts) — Параметры симуляции.
- [src/game/systems/destruction/materialConfig.ts](src/game/systems/destruction/materialConfig.ts) — Слои и свойства материалов.
- [src/game/systems/destruction/destructionConfig.ts](src/game/systems/destruction/destructionConfig.ts) — Разрушение и физика обломков.

## Графика и звук

- [src/game/scenes/workshop/renderingConfig.ts](src/game/scenes/workshop/renderingConfig.ts) — Настройки отрисовки сцены.
- [src/game/systems/environment/space/config.ts](src/game/systems/environment/space/config.ts) — Панорама звёзд, размер планеты и движение спутников.
- [src/game/entities/weapons/variants/cubeBlaster/view/visualConfig.ts](src/game/entities/weapons/variants/cubeBlaster/view/visualConfig.ts) — Поза и отдача бластера.
- [src/game/entities/weapons/variants/hammer/view/visualConfig.ts](src/game/entities/weapons/variants/hammer/view/visualConfig.ts) — Поза и замах молотка.
- [src/game/entities/weapons/view/heldItemMotion/config.ts](src/game/entities/weapons/view/heldItemMotion/config.ts) — Покачивание предметов.
- [src/game/entities/weapons/view/heldItemSwitch/config.ts](src/game/entities/weapons/view/heldItemSwitch/config.ts) — Смена предметов.
- [Каталог звука](src/game/systems/audio/config.ts) задаёт файлы, громкость и группы микшера. Для нового разового эффекта положи файл в `public/assets/audio/` и добавь в `events` запись по образцу `hammerHit: sample('hammer/hit.wav', 'Удар по предмету', { group: 'Молоток', gain: 0.62 })`. Параметр `gain` задаёт громкость от 0 до 1, `cooldownSeconds` — интервал между повторами, `rangeMeters` — дальность в мире. В обработчике события вызови `onSound('hammerHit', position)` или `ctx.sound('hammerHit', position)`. Позицию можно опустить для звука интерфейса. Запись автоматически попадает в предзагрузку и в DEV-микшер (F4 в настройках паузы).
- В том же каталоге `movement` описывает циклы и фазы шагов и пылесоса, а `musicTracks` — потоковые музыкальные дорожки. [GameAudio](src/game/systems/audio/GameAudio.ts) привязывает их запуск и остановку к состоянию игры.
- [src/game/data/settings/GraphicsSettings.ts](src/game/data/settings/GraphicsSettings.ts) — Режим графики.

## Интерфейс

- [src/game/ui/config.ts](src/game/ui/config.ts) — Подсказки ИИ и порог низкого здоровья.
- [src/game/ui/activitySigns/visualConfig.ts](src/game/ui/activitySigns/visualConfig.ts) — Дальность, размеры и анимация табличек.
- [src/game/data/settings/HudStyle.ts](src/game/data/settings/HudStyle.ts) — Стиль интерфейса.
- [src/game/data/settings/LanguageSettings.ts](src/game/data/settings/LanguageSettings.ts) — Язык игры.

## Сборка

- [vite.config.ts](vite.config.ts) — Сборка игры.
- [tsconfig.json](tsconfig.json) — Компиляция TypeScript.
