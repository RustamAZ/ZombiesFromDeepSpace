# Кубоцех: руководство по проекту

Кубоцех сейчас FPS с защитой ядра от волн. Игрок покупает, переносит и устанавливает турели, обслуживает оборону и убирает обломки между волнами. Прототип машины не является частью текущей архитектуры. Это карта **действующего** кода, не список предложений из переписки. При расхождении числа с документацией проверяй конфиг конкретного уровня или типа объекта.

**Быстрый вход:** [жизненный цикл](#жизненный-цикл) · [уровни](#уровни-и-волны) · [объекты](#игровые-объекты) · [ИИ](#цель-и-маршрут) · [выстрел](#от-выстрела-до-разрушения) · [оптимизации](#оптимизации) · [палитра](#палитра) · [индекс полей](#индекс-полей).

## Жизненный цикл

| Владелец | Что делает и куда идти за изменениями |
|---|---|
| [main.ts](src/main.ts), [SceneController](src/game/scenes/SceneController.ts) | Вход из браузера, меню, выбор доступного уровня, запуск/завершение сессии и сохранение профиля. Полноэкранный режим изолирован в [FullscreenController](src/game/platform/FullscreenController.ts). |
| [LevelSession](src/game/levels/LevelSession.ts) | Время жизни одного забега, связь выбранного уровня, игры и результата. При рестарте нужен новый забег, а не новый постоянный профиль. |
| [FirstPersonGame](src/game/shooter/FirstPersonGame.ts) | Собирает Babylon-сцену и Havok, космическое окружение, камеру, ввод, игрока, оружие, снаряды, Workshop и HUD. Здесь находится игровой цикл, пауза, проверка поражения/завершения и освобождение ресурсов. |
| [Workshop](src/game/shooter/Workshop.ts) | Композиция **текущей** карты: геометрия, навигация, реестры целей, врагов, дверей, обломков, турелей, покупки, спавн, монеты. Размещение стен и декора см. [workshopLayout](src/game/shooter/workshopLayout.ts); параметры рендера в [renderingConfig](src/game/shooter/renderingConfig.ts). Не складывать сюда реализацию новых типов оружия/ИИ. |

В активном кадре ввод задаёт действие и движение игрока; обновляются вид оружия, полёт и попадания снарядов, затем мир и UI. В `Workshop.update` порядок важен: обломки → сбор монет → акторы врагов (новый бюджет путей, видимость, обновление каждого незавершённого актора) → контроллер волны → удаление завершённых врагов → доступность уборки → турели → двери. Поэтому снаряд, выпущенный турелью, начнёт обрабатываться системой полёта на следующем обновлении. Отсечение невидимых эффектов не должно ставить на паузу мир. Освобождай созданные меши, тела, слушатели и наблюдатели вместе с их владельцем.

## Уровни и волны

- [LevelDefinition](src/game/levels/LevelDefinition.ts) описывает **данные**: `id`, комнаты/форму, тоннели, боковые окна, необязательные положения мусорного шлюза и склада боеприпасов текущей процедурной карты, спавн игрока/врагов, стартовые турели и монеты, лимиты строительства, волны, бюджет навигации и условие завершения. [LevelRegistry](src/game/levels/LevelRegistry.ts) связывает выбор карты с её описанием и сценарием. Меняй расстановку в конфиге уровня, не в коде конкретного зомби.
- [EnemyWaveController](src/game/waves/EnemyWaveController.ts) получает фабрику спавна, хранит номер волны, остаток очереди/пачки, зарегистрированных врагов и таймеры. Фазы: `preparation → spawning → clearing → objectives → intermission`, либо `complete`. Размер пачки, интервал между пачками, число создаваемых за один кадр и предел одновременно живых врагов **разные ограничения**. При заполнении карты остаток не теряется. Лимит [80 живых](src/game/waves/config.ts) общий для направлений, а не по 80 в каждой комнате. Число оставшихся в волне включает ещё не заспавненных.
- [LevelScenario](src/game/levels/scenarios/LevelScenario.ts) задаёт текст цели, реакцию на события волны и трактовку поражения. [RequirementGroup](src/game/levels/requirements/Requirement.ts) проверяет условия текущего состояния, а не факт нажатия кнопки: например, закрытая дверь после ремонта уже **другой экземпляр**. Уборка требуется там, где реально есть обломки.
- [Обучение](src/game/levels/tutorial/config.ts): две комнаты, одна дверь, турель уже уничтожена. Через 10 с приходят 3 врага. Затем бонус 10 монет, ремонт двери, восстановление турели и уборка; волна из 8; затем обнуление патронов, пополнение, ремонт и уборка. Финал бесконечный, пачки по 5; поражение в финале засчитывается как прохождение. За переходы и достаточность средств отвечает [TutorialScenario](src/game/levels/tutorial/TutorialScenario.ts).
- [Первый уровень](src/game/levels/firstLevel/config.ts): линейная оборона, [SurvivalScenario](src/game/levels/firstLevel/SurvivalScenario.ts). [Второй](src/game/levels/secondLevel/config.ts): доступен сразу, без завершения обучения; та же линейная схема со стартовыми 1000 монетами, боковыми окнами, компактным мусорным шлюзом левее окна комнаты ядра, складом боеприпасов, четырьмя заряженными турелями уровня 2 в каждом из двух обороняемых залов и волнами 10/20/40/80. Стационарных уборщиков на карте со шлюзом нет. [Третий](src/game/levels/thirdLevel/config.ts): восьмиугольный центральный зал, три линии со своими комнатами спавна и обороны; 6 турелей у ядра, по 4 в промежуточных залах. Общее число врагов умножено на три, глобальный лимит живых не умножается.

## Игровые объекты

| Объект | Данные, ответственность и инварианты |
|---|---|
| [PlayerCharacter](src/game/entities/player/PlayerCharacter.ts) | Здоровье 100, скорость 5,8, высота тела 1,7, радиус 0,31, глаза на высоте 1,48. Камера и объём для движения не одно и то же; позиции глаз/ног используются различными системами. Получает ввод и запрашивает выстрел через слот. Баланс в соседнем `config.ts`. |
| [HandItem](src/game/entities/weapons/HandItem.ts), [PlayerEquipment](src/game/entities/weapons/PlayerEquipment.ts), [WeaponSlot](src/game/entities/weapons/WeaponSlot.ts) | Общий контракт ручного предмета задаёт начало, удержание и завершение действия. Три неизменяемых слота `primary / maintenance / cleanup` принадлежат экипировке игрока и сохраняют экземпляры предметов весь забег. Клавиши 1–3 и мобильная панель меняют выбранный слот; смена, пауза и занятые комплектом руки завершают действие. |
| [Weapon](src/game/entities/weapons/Weapon.ts), [CubeBlaster](src/game/entities/weapons/cubeBlaster/CubeBlaster.ts) | Оружие адаптирует общий контракт к `tryFire`. Бластер владеет кулдауном и фабрикой выстрела; [CubeBlasterView](src/game/entities/weapons/cubeBlaster/CubeBlasterView.ts) задаёт визуал, отдачу и дуло. [Hammer](src/game/entities/weapons/hammer/Hammer.ts) выбирает ближайшую цель короткого удара: наносит небольшой урон зомби, между волнами бесплатно восстанавливает двери и турели, а исправной турели временно повышает темп стрельбы. Дальность, урон, интервал, множитель и длительность усиления находятся в соседнем конфиге. |
| [Vacuum](src/game/entities/weapons/vacuum/Vacuum.ts), [TrashAirlock](src/game/entities/airlock/TrashAirlock.ts) | Пылесос доступен только в `objectives / intermission`; при начале боя слот автоматически меняется на бластер. Бак увеличивается после фактического долёта обломка и сохраняется при переключении. Проверка видимости допускает препятствие только непосредственно вокруг центра фрагмента: это позволяет забрать частично застрявший в повреждённой двери мусор, но не всасывать через стены; допуск находится в конфиге пылесоса. На карте со шлюзом чистота означает одновременно 0 обломков на карте и пустой бак. Внутренняя [AirlockDoor](src/game/entities/airlock/AirlockDoor.ts) ручная и неразрушаемая; её закрытое состояние ограничивает движение игрока без динамически добавляемых Havok-тел. Кнопка запуска зелёная только при закрытой двери и загруженной камере, а цикл блокирует вход до закрытия наружной створки. Шлюз не заменяет обзорное окно: выброс виден через соседнее окно, смотрящее прямо в космос. |
| [AmmoCrate](src/game/entities/ammo/AmmoCrate.ts), [AmmoDepot](src/game/entities/ammo/AmmoDepot.ts) | Ящик стоит 3 монеты и содержит 30 патронов; баланс находится в соседнем `config.ts`. Склад создаётся только если его позиция задана уровнем, но переноска, повторный подбор и зоны подачи работают глобально. Ящик занимает общий `CarrySlot`, ставится по R и подбирается по E даже во время боя. В зоне исправной турели ящики ждут до 0 патронов; затем ровно один исчезает и загружает до 30 патронов. |
| [Projectile](src/game/entities/projectiles/Projectile.ts) | Направление, конфиг полёта, источник, данные эффекта, обработчик попадания. [CubeProjectile](src/game/entities/projectiles/cubeProjectile/CubeProjectile.ts) и [ExplosiveCubeProjectile](src/game/entities/projectiles/explosiveCubeProjectile/ExplosiveCubeProjectile.ts) определяют разные последствия одного контакта. [ProjectileEffects](src/game/entities/projectiles/ProjectileEffects.ts) отвечает за визуал, не за дополнительные попадания. |
| [Enemy](src/game/entities/enemies/Enemy.ts), [VoxelZombie](src/game/entities/enemies/voxelZombie/VoxelZombie.ts) | Общий контракт состояния, позиции, точки прицеливания, обновления и окончания смерти. У зомби hard-модель 5×9×3 с шагом 0,2; 120 HP, удар 10, скорость преследования 70% базовой скорости игрока. Умирает от HP, **не** от процента выбитых кубиков. Попадание даёт краткий откат и замедление на 0,15 с. См. [баланс](src/game/entities/enemies/voxelZombie/config.ts). |
| [Turret](src/game/entities/turrets/Turret.ts), [CubeTurret](src/game/entities/turrets/cubeTurret/CubeTurret.ts) | Уровень, позиция, здоровье, текущие/макс. патроны, боеготовность, дальность захвата, операции стрельбы, смерти, обслуживания и улучшения. Реализация выбирает видимую цель и тратит патрон при выстреле; свой выход ствола у [CubeTurretVisual](src/game/entities/turrets/cubeTurret/CubeTurretVisual.ts). База: 100 HP, радиус захвата 13, 30/50 патронов (уровень может переопределить старт). Молоток восстанавливает уничтоженную турель в прежнем слоте и уровне с 0 патронов; удар по исправной турели временно умножает частоту на 1,10 и обновляет таймер. Улучшение за 15 даёт увеличенный корпус/голову и взрывной заряд, темп ×0,8. Конкретные уровни и фабрики в [конфиге](src/game/entities/turrets/cubeTurret/config.ts). |
| [Core](src/game/entities/core/Core.ts) | Главная цель, позиция, 200 HP, получение урона и уничтожение. [CoreVisual](src/game/entities/core/CoreVisual.ts) владеет геометрией. Поражение ядра или игрока завершает забег с учётом правил сценария. |
| [SlidingDoor](src/game/entities/doors/SlidingDoor.ts) | Две настоящие разрушаемые створки, начальное/оставшееся число ячеек, состояние, прогресс хода и таймер закрытия. Три слоя по толщине. E раздвигает створки, закрытие автоматически через 3 с с проверкой игрока в проёме. При потере ≥80% нельзя открыть, можно ремонтировать. Навигация учитывает движение и остаток геометрии. Не добавляй неразрушаемую заглушку вместо створок. [Визуал](src/game/entities/doors/SlidingDoorVisual.ts). |
| [CleanupButton](src/game/entities/cleanup/CleanupButton.ts), [CoinPickup](src/game/entities/coins/CoinPickup.ts) | Уборщик привязан к зоне комнаты и её коридора; тянет мусор к низу устройства, уменьшает лишь в конце. Подбираемая монета висит, вращается и притягивается; начисление один раз при подборе, а не при появлении. |
| [CarrySlot](src/game/entities/carry/CarrySlot.ts), [BuildCatalog](src/game/building/BuildCatalog.ts), [PlacementGrid](src/game/building/PlacementGrid.ts) | Один переносимый предмет: строительный комплект или ящик боеприпасов. Каталог связывает тип комплекта, цену и фабрику; сетка владеет идентификаторами комнаты/ячейки и занятостью. [BuildingView](src/game/building/BuildingView.ts) отображает магазин, комплект и предпросмотр. E купить/поднять, Q установить комплект после повторной проверки места и видимости, R положить переносимый предмет. Стартовые и уничтоженные турели занимают слот. По умолчанию 4 на комнату; уровень вправе изменить предел. |
| [RunProfile](src/game/profile/RunProfile.ts), [PlayerProfile](src/game/profile/PlayerProfile.ts) | Монеты забега живут до рестарта. Постоянные золото, опыт, признак пройденного обучения сериализуются по [PlayerProfileData](src/game/profile/PlayerProfileData.ts) через [ProfileRepository](src/game/profile/ProfileRepository.ts); сейчас localStorage, ключ `kubotseh-profile-v1`, не сервер Яндекса. Не платить за ремонт из постоянного золота. |

[Экономика](src/game/economy/config.ts): ремонт дверей и турелей бесплатный, выполняется молотком только в `objectives / intermission` и не пополняет боезапас. На карте со складом прямой платной заправки нет: игрок покупает ящик за 3 монеты и физически доставляет 30 патронов. Старые карты без склада сохраняют прямую заправку, чтобы не ломать текущий сценарий обучения. Монеты также расходуются на новую турель и улучшение. Строительные покупки разрешены до/между волнами, а ящики можно покупать и переносить во время боя. Для новой турели синхронно регистрировать слот, цель врагов, столкновения, зону боеприпасов и UI. Неподвижные объёмы для движения игрока см. [staticBlocker](src/game/entities/staticBlocker.ts).

## Цель и маршрут

1. [ZombieTargetPriority](src/game/entities/enemies/voxelZombie/ZombieTargetPriority.ts) решает **кого** преследовать. Один выбор намерения при фактическом входе в комнату, не каждый кадр, не в коридоре и не от получения урона. Веса `игрок / турель / ядро`: если есть вооружённая турель, `30/40/30`; если только пустые, `45/10/45`; если турелей нет, `50/0/50`. См. [targetingConfig](src/game/entities/enemies/voxelZombie/targetingConfig.ts). Выбор намерения не гарантирует доступность конкретной цели: проверяется строгий маршрут; запасная цель продвижения — ядро. После уничтожения турели можно выбрать следующую. Если игрок телом мешает пройти, это отдельное прерывание на игрока. Не возвращать старый случайный агр на каждый выстрел.
2. [EnemyController](src/game/entities/enemies/EnemyController.ts) ведёт состояние движения/атаки, включая `idle`, `chase`, `investigate`, `windup`, `recovery`, `dead`. Общие состояния восприятия и последней известной точки не заменяют политику выбора цели в tower-defense. Зомби отвечает за свою позу, поворот головы, урон и удары по двери. Удар имеет подготовку, момент нанесения и восстановление: скорость анимации не должна незаметно менять частоту урона.
3. [NavigationGrid](src/game/navigation/NavigationGrid.ts) индексирует твёрдые объёмы по колонкам XZ, допускает несколько высот и проверяет просвет под радиус и высоту агента. Граф `ngraph.graph`, поиск `nba` из `ngraph.path`; для диагональных комнат учитываются ориентированные поверхности. [NavigationAgent](src/game/navigation/NavigationAgent.ts) хранит конечную цель, путь, текущую точку и препятствие. Сначала пробуется свободный маршрут, включая обход и проходимую щель. Только если свободного маршрута нет, допустим путь через разрушаемое препятствие: подойти к нему, ударить, пересмотреть путь. Ящики/стены, не помеченные доступными для пробития, не превращаются в цели только из-за попадания на прямую.
4. Изменение геометрии двери обновляет колонки через `NavigationGrid.replace`, инвалидирует локальные связи и увеличивает `revision`. Агенты могут взять новый проходимый путь после удара **игрока или зомби**, не бросая финальную цель и не перебрасывая шанс агра.
5. [PathBuildQueue](src/game/navigation/PathBuildQueue.ts) раздаёт разрешения FIFO (`beginFrame`, `tryAcquire`, `cancel`). На уровнях 2 и 3 бюджет **2 построения на кадр на весь мир**, включая строгие проверки достижимости; ожидание бюджета не равно «пути нет». [CrowdIndex](src/game/navigation/CrowdIndex.ts) ищет соседей локально; [LocalCrowdFlow](src/game/navigation/LocalCrowdFlow.ts) занимается движением среди соседей и обходом затора. Это не общий маршрут на всех зомби и не повод запускать поиск графа для каждого смещения.
6. [ZombieAnimationVisibility](src/game/entities/enemies/voxelZombie/ZombieAnimationVisibility.ts) учитывает расширенный конус камеры и прямую видимость с ограниченным бюджетом проверок. Отключаются визуальные обновления, но не движение, урон, атаки по дверям или завершение смерти. Смерть: падение назад, затем `collapseRigidBands` в финальной позе; не пересоздавать модель из отдельных физических кубов.

## От выстрела до разрушения

1. Оружие определяет интервал, скорость, дальность, урон и тип снаряда. [ProjectileSpawner](src/game/shooter/ProjectileSpawner.ts) задаёт место вылета из дула, а не из глаз. [ProjectileSystem](src/game/shooter/ProjectileSystem.ts) за шаг проверяет **отрезок полёта** до первого столкновения; это не Havok-тело на каждый снаряд. `Impact` передаёт `damage`, `penetration`, `impactRadius`, необязательные `source` и `forceDestruction`. Дальность полёта, дальность захвата турели и радиус поражения — разные величины.
2. Прямое попадание: [VoxelDamageTarget.hit](src/game/shooter/VoxelDamageTarget.ts) отсекает модель по мировому AABB, берёт ячейки ограничивающего бокса взрыва и проверяет расстояние до их центров. При контакте сообщает владельцу об уроне. Затем фильтрует кандидатов по слою, выбирает ближайшие (не более `floor(damage)`), ищет утратившие опору группы и применяет план. Регистрация удара не означает обязательный отрыв вокселя.
3. [VoxAsset](src/game/entities/voxel/VoxAsset.ts) читает .vox в палитру и ячейки. [VoxelModel](src/game/entities/voxel/VoxelModel.ts) хранит целые ячейки, их ID, сеточные координаты, чанки, цвет и исходную глубину. Глубина считается **по форме заполненной модели**: от поверхности по шести соседям, затем ранжирование по глубине с разрешением равенств. `depth01` — нормированный ранг от оболочки к центру; пробитая дырка не пересчитывает материал соседей как новую наружную оболочку.
4. [VoxelLayerResolver](src/game/entities/voxel/VoxelLayerResolver.ts) возвращает для материала и `depth01` разрушаемость, порог, множители разброса и инерции. `soft`: весь объём, порог 0,03; `normal`: при глубине от 0,7 ядро нерушимо, порог оболочки 0,6; `hard`: ядро от 0,3, порог оболочки 0,8. Историческое название `breakSpeedRatio`: в шутере сравнивается с `penetration × impactStrength`, это **не** проверка скорости игрока. Принудительное разрушение обходит фильтр слоя.
5. [VoxelImpactMaterialController](src/game/entities/voxel/VoxelImpactMaterialController.ts) задаёт импульсы. [VoxelImpact](src/game/entities/voxel/VoxelImpact.ts) разделяет вход (`contactPoint`, нормаль, глубина, проникновение; ID/позиция/глубина/сила кандидата) и выход: **`removedVoxelIds`** описывает дыру, **`debrisEntries`** — начальные линейные и угловые скорости обломков. Размер визуального/физического бюджета не должен менять форму дыры.
6. [VoxelStructure](src/game/entities/voxel/VoxelStructure.ts) считает связность **по граням**, а не по касанию углов. Для модели с `floorY` опора задаётся полом; без него опорой может быть неразрушаемое ядро. Отсоединённая группа осыпается даже вне прямого пятна попадания. Для длинных кусков (от 9 ячеек) середина разламывается с отдельными мелкими обломками. [RigidVoxelFragment](src/game/entities/voxel/RigidVoxelFragment.ts) строит общую геометрию куска; [VoxelSolidBody](src/game/entities/voxel/VoxelSolidBody.ts) укрупняет соседние ячейки в боксы составной физической формы.
7. [VoxelDebrisController](src/game/entities/voxel/VoxelDebrisController.ts) владеет жизненным циклом обломков, их физикой/упрощённым движением, повторным толчком и уборкой. Ручной пылесос резервирует подходящий фрагмент из этого же реестра; до достижения сопла он остаётся в очереди, а отмена тяги возвращает его на карту. В [destructionConfig](src/game/entities/voxel/destructionConfig.ts) 100 физических тел, до 24 за удар; это **не** предел числа видимых кубиков. [DebrisCubeBatch](src/game/entities/voxel/DebrisCubeBatch.ts) рисует мелкие декоративные кубики Babylon thin instances. Не создавать по мешу и телу на каждый целый воксель.
8. **Взрыв по врагам — другой путь.** В радиусе цель получает урон один раз; декоративные частицы не являются снарядами и не наносят вторичный урон. `hitFromBlast` уведомляет владельца и просит `chipBlastShell` отделить ближайшую подходящую наружную ячейку; без поиска связности, отдельного луча видимости или нового физического тела на каждую жертву. Не подставлять тяжёлый `hit` в цикл массового урона.

## Ввод, UI и расширение

- [GameInput](src/game/input/GameInput.ts) и [InputController](src/game/input/InputController.ts) отделяют намерение от устройства. DesktopInput: мышь/клавиатура; MobileInput + [MobileControls](src/game/ui/mobile/MobileControls.ts): левый джойстик, правая область обзора, удержание/перетаскивание огня одновременно стреляет и поворачивает камеру. Определение мобильного устройства не зависит от ширины окна. [LookSensitivity](src/game/input/LookSensitivity.ts) и [SettingsScreen](src/game/ui/SettingsScreen.ts) разделяют настройки мыши/касания. Звук и громкость принадлежат [GameAudio](src/game/audio/GameAudio.ts).
- Тексты действий и HUD в [texts.ts](src/game/ui/texts.ts), целей и уровней в [levelTexts.ts](src/game/ui/levelTexts.ts). Компоновка [RunHud](src/game/ui/RunHud.ts): слева здоровье игрока, монеты, опыт и задачи; по центру здоровье ядра, номер волны и оставшиеся враги/таймер; справа отдельный [TurretStatusHud](src/game/ui/TurretStatusHud.ts) с круглыми индикаторами турелей и кнопка настроек над ним. Индикатор турели показывает центральное состояние и круговой остаток патронов без заголовка, общего счётчика и ящиков. На узком или низком горизонтальном экране те же три зоны уменьшаются независимо; турели остаются видимыми, а мобильные слоты располагаются снизу по центру между динамическим джойстиком и кнопками действий. [WorldLabelsOverlay](src/game/ui/WorldLabelsOverlay.ts) отвечает за мировые метки, [WorldInteractionPanel](src/game/ui/WorldInteractionPanel.ts) — за объёмные подсказки. UI не должен списывать деньги, решать, повреждена ли дверь, или запускать волну. [DefeatScreen](src/game/ui/DefeatScreen.ts) и [LevelResultScreen](src/game/ui/LevelResultScreen.ts) не подменяют правила завершения уровня.
- Контракт абстрактного игрового объекта объявляет поля и методы **без реализации**. Изменяемое состояние экземпляра отдельно от конфига; параметры с единицами и баланс конкретного представителя — в соседнем `config.ts`. Визуал не владеет здоровьем, агром или ценами. Для нового типа снаряда реализуй `Projectile` и привяжи фабрику в конфиге оружия/уровня турели. Для нового уровня: описание + при необходимости сценарий/требования, регистрация, текст и доступность в меню.
- Сборка: `npm ci` по lockfile, `npm run build` (TypeScript + Vite); ручной запуск `npm run dev`. Деплой: [GitHub Pages workflow](.github/workflows/deploy-pages.yml). Для проверки геймплея: отдельно обучение/ремонт, свободная и заблокированная дверь, массовый взрыв, отсутствие врагов в кадре, рестарт и мобильный ввод. Производственный HUD не является профилировщиком; не возвращай покадровые счётчики и временные тестовые переключатели.

### Правила при расширении

- Каждой реализации отводится свой каталог. Тип и базовые значения конфига лежат на уровне семейства (например, `WeaponConfig` и `defaultWeaponConfig`). Конструктор принимает конфиг варианта; изменяемые таймеры не записываются в общие настройки.
- Магазин не выдаёт второй комплект, пока первый не установлен, и не продаёт при отсутствии свободного места. Улучшение сохраняет слот, здоровье и боезапас турели; восстановление уничтоженной сохраняет уровень и возвращает полный боезапас.
- На третьем уровне спавн чередует направления с общим бюджетом создания за кадр. Пара комнат тоннеля задаётся от внешней к внутренней; коридор обслуживает уборщик внутренней комнаты.
- При смене карты освободи старую сессию. Проверяй доступность уровня при запуске, а не только на кнопке меню. Завершение обучения сразу сохраняется через репозиторий; отсутствие флага в старом профиле v1 означает «не пройдено», а не сброс ресурсов. Снимков разрушений и сохранения посреди забега нет.
- Бонус обучения и обнуление боезапаса применяются один раз за завершённую волну. При расчёте недостающих средств учитываются несобранные монеты. Обычные уровни субсидии не получают. Уборка завершается после анимации, а не при нажатии кнопки. Финал обучения: по 5 врагов каждые 5 секунд, до 30 живых.
- Роль касания определяется при нажатии относительно `canvas.getBoundingClientRect()` и сохраняется до отпускания. Поля вокруг игры не участвуют во вводе. Используй отдельные pointer ID для движения, обзора и кнопок, не имитируй клавиатуру. Только кнопка огня совмещает действие с обзором; при отпускании возвращается на место. Сбрасывай указатели при паузе, потере фокуса, скрытии вкладки, изменении размера, смене уровня и освобождении сцены.
- UI читает доступные команды из `Workshop.getInteractions`. Выполнение через `tryInteract` / `tryPurchase` заново проверяет дистанцию, цель, цену и фазу. Не дублируй эти проверки в мобильных кнопках.
- Полноэкранный режим на мобильном запрашивается для корня документа при первом `pointerdown`, с WebKit-вариантом и повтором при старте/возобновлении. На ПК сначала запрашивай pointer lock. Контекстное меню блокируется внутри `#game-frame`. Оставляй нативный viewport и `100dvh` у `#app`; жесты масштабирования ограничивай на игровой поверхности. При смене ориентации пересчитывай разрешение canvas с ограничением DPR из `renderingConfig.ts`.
- **Идея, не реализована:** если поиск пути вновь станет узким местом, попробовать обратное поле направлений к конкретной неподвижной цели (сначала к ядру). Ключом служит ID цели, не намерение группы. При изменении проходимости поле устаревает; избегание соседей и выбор позиции для удара остаются локальными.

## Оптимизации

Замеры ниже взяты из ручных прогонов второго уровня. Разбивка HUD относится к худшему кадру за 5 секунд, а не к среднему. Состав кадра и число живых врагов менялись, поэтому это ориентиры, не изолированные A/B-тесты.

| Участок | Что изменили | Что выиграли |
|---|---|---|
| Навигация | Общая FIFO-очередь на построение маршрутов и проверку достижимости целей; на стресс-карте до 2 построений за кадр. При изменении двери устаревают затронутые связи сетки. | Вместо всплеска в 25 вызовов за 55 мс работа распределена по кадрам. Часто 1–5 мс за два вызова; холодный старт всё ещё давал 21,6 мс. |
| Соседи и выбор цели | Пространственный индекс толпы вместо полного обхода всех пар. Намерение выбирается при входе в комнату; результаты проверки достижимости учитывают ревизию сетки. | При ~170 живых проверка соседей занимала порядка 0,4–1 мс. Толпа остаётся плотной у двери, но далёкие враги не участвуют в каждой проверке. |
| Поза зомби | Не обновляем неизменившуюся позу; движение, поворот, удар и падение обновляют нужные части. | Вместо наблюдавшихся 12,1 мс на позу в тяжёлом кадре поздние замеры часто показывали 0–1,2 мс. |
| Спавн волн | Логическая пачка сохраняется, создание врагов распределено по кадрам (до 2 за кадр на стресс-карте). | Пачка из 10 больше не требует создать 10 моделей за один кадр. |
| Прицеливание турелей | Сначала отсев по дальности; если кандидат закрыт стеной, проверка следующего переносится на следующий кадр. Перед выстрелом видимость подтверждается. | До изменения встречалось 22,7 мс на турели ещё до стрельбы. В поздних снимках обычно около 0–2,6 мс. |
| Геометрия и обломки | Неподвижный декор объединён по материалу; мелкие декоративные кубики рисуются батчем, отдельные физические обломки живут в ограниченной очереди. | При ~165–170 врагах: около 1650–1810 вызовов отрисовки до батча против 734–785 после, при этом 1200–1400 кубиков оставались видимыми в батче. |
| Взрывной урон | Одно попадание по каждой цели в радиусе, без луча на каждого зомби. Для визуального скола отделяем не более одного ближнего вокселя, без проверки связности и нового физического тела. | На сопоставимых снимках при ~170 врагах p95 кадра был 22,2 мс до упрощения и 18,9 мс после. Это время всего кадра, не только взрыва. |
| Диагностика (завершена) | Во время ручных стресс-тестов сравнивали p95 и разбивку пикового кадра по подсистемам. В игровой версии замеры и отладочный HUD удалены. | Замеры помогли отделить затраты навигации от урона и отрисовки; сами по себе они не ускоряли игру. |

Для сравнения прогонов: одна карта, та же волна, схожее количество живых и тот же ракурс. Старт до стрельбы сравнивать отдельно от боя у разрушенной двери. Бюджет для 60 FPS составляет 16,7 мс на кадр.

Дополнительно на трёхлучевой карте: общий потолок 80 живых оставляет остальных в очереди волны; отключение поз за стенами/вне конуса не отключает бой; падение завершается распадом по полосам вместо дорогой полной фрагментации. Это действующие ограничения, не обещание фиксированного FPS.

## Палитра

| Элемент | Цвета |
| --- | --- |
| Каркас и нижняя обшивка | тёмно-синий `#223D4B`, бирюзовый `#278784` |
| Стены и световые панели | мятный `#9CDED0`, сливочный `#F2ECCD` |
| Акценты и путевая разметка | коралловый `#EE6748`, жёлтый `#FFCB46` |
| Пол и швы плитки | серо-зелёный `#647B81`, тёмный шов `#4B646A` |
| Оконное стекло | временно полностью прозрачное (`alpha 0`), коллизия сохраняется |
| Космическое окружение | почти чёрная панорама `space-panorama-voxel-v5-dense.png` с плотными белыми звёздами и одной резкой воксельной планетой; фильтрация `NEAREST` без mipmaps |
| Разрушаемая перегородка | кирпич `#EB744C`, шов `#D55A40`, кольца мишени `#FFD36A` и `#F4EBCB`, центр `#354754` |
| Золотистый ящик | `#FFC558`, `#CE873C`, `#FFF1AE` |
| Синий ящик | `#597B9F`, `#354D73`, `#9ADCD6` |
| Кубический бластер | рукоять `#244353`, корпус `#268F91`, накладка `#EFD98F`, ствол `#DB603F`, мушка `#FFE15A` |
| Летящий заряд | `#FFDB47` |

Цвета ящиков относятся к художественному набору; наличие цвета не означает наличие такого объекта на каждом уровне.

## Индекс полей

Ниже реальные имена полей, геттеров и параметров-свойств классов на момент передачи. Левая колонка ведёт к объявлению и его типам. Публичные поля базового класса также действуют для наследников. Внутренние поля приведены для поиска реализации, **не как API**; обычные методы и локальные переменные не перечислены.

<details>
<summary>Сущности: классы и поля</summary>

| Класс | Открытые поля / геттеры | Внутреннее состояние / зависимости |
|---|---|---|
| [CarrySlot](src/game/entities/carry/CarrySlot.ts) | `item` | `value` |
| [CleanupButton](src/game/entities/cleanup/CleanupButton.ts) | `roomId`, `visual`, `bounds`, `config`, `position` | — |
| [CleanupButtonVisual](src/game/entities/cleanup/CleanupButtonVisual.ts) | `root` | `lamp` |
| [CoinPickup](src/game/entities/coins/CoinPickup.ts) | `mesh` | `material`, `hoverPosition`, `phase`, `attracted` |
| [Core](src/game/entities/core/Core.ts) | `visual`, `config`, `health`, `maxHealth`, `isDestroyed`, `position` | `currentHealth`, `destroyed`, `onDestroyed` |
| [CoreVisual](src/game/entities/core/CoreVisual.ts) | `root` | — |
| [SlidingDoor](src/game/entities/doors/SlidingDoor.ts) | `visual`, `targets`, `yaw`, `width`, `config`, `state`, `isDamaged`, `isJammed`, `position` | `initialCells`, `stateValue`, `closeIn`, `slideProgress`, `center`, `onClosed`, `onOpened`, `remainingCells` |
| [SlidingDoorVisual](src/game/entities/doors/SlidingDoorVisual.ts) | `left`, `right` | `closedLeft`, `closedRight`, `yaw`, `layers` |
| [Enemy](src/game/entities/enemies/Enemy.ts) | `config`, `state`, `deathComplete`, `position`, `aimPoint` | — |
| [EnemyController](src/game/entities/enemies/EnemyController.ts) | `state`, `position`, `yaw`, `playerBlocked`, `assaultPosition`, `breachCell`, `attackLean` | `agent`, `assaultAgent`, `knockbackVelocity`, `separationDirection`, `timer`, `hitSlowFor`, `attackTarget`, `stalledFor`, `stallProbeInterval`, `stallAnchor`, `stuckDoor`, `assault`, `assaultRetryIn`, `flow`, `grid`, `cfg`, `crowd` |
| [VoxelZombie](src/game/entities/enemies/voxelZombie/VoxelZombie.ts) | `config`, `target`, `state`, `deathComplete`, `position`, `aimPoint` | `ai`, `priority`, `face`, `eyes`, `eyePaint`, `health`, `deathTime`, `deathCollapsed`, `headPivot`, `headYaw`, `appliedHeadYaw`, `poseSkipped`, `desiredHeadYaw`, `lastAimYaw`, `lastAimTarget`, `lastAimingAttack`, `lastBodyYaw`, `lastLean`, `lastFeet`, `faceOffset`, `windupEyes`, `wallAttackPhase`, `wallAttackTime`, `wallAttackDirection`, `wallAttackLean`, `attackCell`, `ownMeshes`, `scene`, `grid`, `obstacleBreaker`, `crowd`, `onDefeated`, `getTargetContext` |
| [ZombieAnimationVisibility](src/game/entities/enemies/voxelZombie/ZombieAnimationVisibility.ts) | — | `states`, `end`, `hit`, `cursor`, `available` |
| [ZombieTargetPriority](src/game/entities/enemies/voxelZombie/ZombieTargetPriority.ts) | — | `roomId`, `intent`, `current`, `blocked`, `core` |
| [PlayerCharacter](src/game/entities/player/PlayerCharacter.ts) | `equipment`, `camera`, `visibilityHeight`, `visibilityRadius`, `health`, `feet`, `maxHealth`, `isDead`, `isAlive`, `eyes` | `body`, `controller`, `gravity`, `equipmentValue` |
| [Projectile](src/game/entities/projectiles/Projectile.ts) | `direction`, `config`, `source`, `effect` | — |
| [ProjectileEffects](src/game/entities/projectiles/ProjectileEffects.ts) | — | `fragments`, `scene`, `material` |
| [CubeProjectile](src/game/entities/projectiles/cubeProjectile/CubeProjectile.ts) | `effect`, `direction`, `source`, `config` | — |
| [ExplosiveCubeProjectile](src/game/entities/projectiles/explosiveCubeProjectile/ExplosiveCubeProjectile.ts) | `direction`, `source`, `config`, `effect` | — |
| [Turret](src/game/entities/turrets/Turret.ts) | `range`, `level`, `health`, `maxHealth`, `ammo`, `maxAmmo`, `isDestroyed`, `isArmed`, `position` | — |
| [CubeTurret](src/game/entities/turrets/cubeTurret/CubeTurret.ts) | `visual`, `config`, `level`, `range`, `health`, `maxHealth`, `ammo`, `maxAmmo`, `isDestroyed`, `isArmed`, `position` | `currentHealth`, `currentAmmo`, `nextShotAt`, `target`, `candidates`, `candidateIndex`, `nextScanAt`, `destroyed`, `damageSource`, `levelIndex`, `scene`, `projectiles`, `enemies`, `onShot` |
| [CubeTurretVisual](src/game/entities/turrets/cubeTurret/CubeTurretVisual.ts) | `root`, `head`, `muzzle` | — |
| [BatchedDebrisCube](src/game/entities/voxel/DebrisCubeBatch.ts) | `position`, `rotation`, `scaling`, `slot` | `bounds`, `orientation`, `size`, `matrix`, `batch`, `side` |
| [DebrisCubeBatch](src/game/entities/voxel/DebrisCubeBatch.ts) | — | `scenes`, `mesh`, `cubes`, `matrices`, `colors`, `resize`, `matricesDirty`, `colorsDirty` |
| [VoxelDebrisController](src/game/entities/voxel/VoxelDebrisController.ts) | `count` | `queue`, `capacity` |
| [VoxelImpactMaterialController](src/game/entities/voxel/VoxelImpactMaterialController.ts) | — | `layerResolver` |
| [VoxelLayerResolver](src/game/entities/voxel/VoxelLayerResolver.ts) | — | — |
| [VoxelModel](src/game/entities/voxel/VoxelModel.ts) | `remainingCells` | `root`, `debris`, `materials`, `localMin`, `localMax`, `chunkSize`, `pieces`, `piecesById`, `piecesByGridKey`, `chunks`, `intactMaterial`, `palette`, `nextPieceId`, `activePieceCount`, `gridSizeX`, `gridSizeY`, `gridSizeZ`, `gridOrigin`, `floorAnchors`, `blastShell`, `solidBody`, `hasLocalDeformation`, `debrisFloorY`, `scene`, `voxelSize`, `debrisController`, `rotationY`, `mobile` |
| [HandItem](src/game/entities/weapons/HandItem.ts) | `config`, `view` | — |
| [PlayerEquipment](src/game/entities/weapons/PlayerEquipment.ts) | `slots`, `selectedId`, `selectedSlot` | `selected`, `actionActive`, `blockActionUntilRelease` |
| [Weapon](src/game/entities/weapons/Weapon.ts) | `config`, `view` | — |
| [WeaponSlot](src/game/entities/weapons/WeaponSlot.ts) | `id`, `order`, `item` | — |
| [CubeBlaster](src/game/entities/weapons/cubeBlaster/CubeBlaster.ts) | `config`, `view` | `nextShotTime`, `spawner` |
| [CubeBlasterView](src/game/entities/weapons/cubeBlaster/CubeBlasterView.ts) | `muzzle` | `root`, `kick` |

</details>

<details>
<summary>Управление миром и сервисы: классы и поля</summary>

| Класс | Открытые поля / геттеры | Внутреннее состояние / зависимости |
|---|---|---|
| [GameAudio](src/game/audio/GameAudio.ts) | `volume` | `context`, `master`, `lastPlayed`, `level` |
| [BuildCatalog](src/game/building/BuildCatalog.ts) | — | `definitions` |
| [BuildingView](src/game/building/BuildingView.ts) | `station` | `door`, `package`, `preview`, `held`, `paint`, `panel`, `time` |
| [PlacementGrid](src/game/building/PlacementGrid.ts) | — | `occupied`, `roomCounts`, `limits` |
| [DesktopInput](src/game/input/DesktopInput.ts) | `moveX`, `moveZ`, `primaryAction` | `keys`, `commands`, `look`, `primaryActionValue`, `enabled`, `events`, `canvas` |
| [GameInput](src/game/input/GameInput.ts) | `moveX`, `moveZ`, `primaryAction` | — |
| [InputController](src/game/input/InputController.ts) | `sensitivity`, `mode`, `moveX`, `moveZ`, `primaryAction` | `desktop`, `mobile`, `modeValue`, `playing`, `active` |
| [LookSensitivity](src/game/input/LookSensitivity.ts) | — | `values` |
| [MobileInput](src/game/input/MobileInput.ts) | `moveX`, `moveZ`, `primaryAction` | `controls`, `commands`, `events`, `movement`, `lookPointer`, `firePointer`, `movementX`, `movementZ`, `look`, `primaryActionValue`, `enabled`, `canvas` |
| [LevelSession](src/game/levels/LevelSession.ts) | `level` | `game` |
| [SurvivalScenario](src/game/levels/firstLevel/SurvivalScenario.ts) | `objective`, `defeatCompletesLevel`, `requirements` | `context`, `finalWave` |
| [StateRequirement](src/game/levels/requirements/Requirement.ts) | `label`, `complete` | `check` |
| [RequirementGroup](src/game/levels/requirements/Requirement.ts) | `items`, `complete` | — |
| [LevelScenario](src/game/levels/scenarios/LevelScenario.ts) | `objective`, `requirements`, `defeatCompletesLevel` | — |
| [TutorialScenario](src/game/levels/tutorial/TutorialScenario.ts) | `objective`, `requirements`, `defeatCompletesLevel` | `completedWave`, `context` |
| [PointBuckets](src/game/navigation/CrowdIndex.ts) | `cells`, `membership` | — |
| [CrowdIndex](src/game/navigation/CrowdIndex.ts) | — | `bodies`, `reservations` |
| [LocalCrowdFlow](src/game/navigation/LocalCrowdFlow.ts) | `steer` | `lookAhead`, `interval`, `near`, `probe`, `step`, `heading`, `side`, `retryIn`, `steering`, `grid`, `crowd`, `spacing` |
| [NavigationAgent](src/game/navigation/NavigationAgent.ts) | `waypoints`, `plannedBreakTarget`, `readyToBreak` | `route`, `goal`, `revision`, `canBreach`, `door`, `offRoute`, `lastX`, `lastZ`, `shortcutIn`, `grid`, `builds` |
| [NavigationGrid](src/game/navigation/NavigationGrid.ts) | `revision`, `radius`, `height` | `columns`, `graph`, `nodes`, `edgeCache` |
| [PathBuildQueue](src/game/navigation/PathBuildQueue.ts) | — | `waiting`, `reserved`, `available`, `limit` |
| [FullscreenController](src/game/platform/FullscreenController.ts) | — | `touchAttempted` |
| [PlayerProfile](src/game/profile/PlayerProfile.ts) | `tutorialCompleted`, `gold`, `experience` | `goldValue`, `experienceValue`, `tutorialCompletedValue` |
| [LocalProfileRepository](src/game/profile/ProfileRepository.ts) | — | `key` |
| [RunProfile](src/game/profile/RunProfile.ts) | `coins` | `coinsValue` |
| [SceneController](src/game/scenes/SceneController.ts) | — | `menu`, `frame`, `workshop`, `canvas`, `startButton`, `menuStatus`, `status`, `events`, `fullscreen`, `audio`, `state`, `game`, `repository`, `profile`, `tutorialButton`, `firstLevelButton`, `secondLevelButton`, `thirdLevelButton` |
| [FirstPersonGame](src/game/shooter/FirstPersonGame.ts) | `level` | `events`, `touchPlaying`, `pausedFromTouch`, `time`, `player`, `environment`, `workshop`, `projectiles`, `hud`, `equipmentHud`, `worldLabels`, `settings`, `input`, `defeat`, `canvas`, `engine`, `scene`, `audio`, `profile`, `onResult`, `onMenu`, `saveProgress`, `playing` |
| [SpaceEnvironment](src/game/environment/space/SpaceEnvironment.ts) | — | `dome`, `material`, `panorama`, `config` |
| [ProjectileSpawner](src/game/shooter/ProjectileSpawner.ts) | — | `muzzle`, `projectiles`, `source` |
| [ProjectileSystem](src/game/shooter/ProjectileSystem.ts) | — | `active`, `material`, `effects`, `impactContext`, `scene`, `onImpact` |
| [VoxelDamageTarget](src/game/shooter/VoxelDamageTarget.ts) | `model` | `layers`, `material`, `onImpact` |
| [Workshop](src/game/shooter/Workshop.ts) | `carry`, `runProfile`, `core`, `trashAirlock`, `waves`, `scenario`, `canUseVacuum`, `placedTurrets`, `optionalPurchaseCoins`, `placedDoors`, `placedCleanupButtons`, `level` | `placement`, `roomEntries`, `spawnRooms`, `spawnCursor`, `catalog`, `groundKit`, `shopPosition`, `buildingView`, `candidate`, `materials`, `trim`, `targets`, `registeredTargets`, `grid`, `pathBuilds`, `crowd`, `gridReady`, `obstacles`, `doors`, `enemies`, `animationVisibility`, `enemyTargets`, `enemyMeshOwners`, `turrets`, `roomTurrets`, `accessibility`, `slidingDoors`, `coins`, `cleanupButtons`, `coreTarget`, `debris`, `vacuum`, `scene`, `projectiles`, `profile`, `onSound` |
| [DefeatScreen](src/game/ui/DefeatScreen.ts) | — | `root` |
| [LevelResultScreen](src/game/ui/LevelResultScreen.ts) | — | `root` |
| [RunHud](src/game/ui/RunHud.ts) | — | `root`, `player`, `core`, `wallet`, `gold`, `experience`, `wave`, `center`, `centerHeading`, `centerMain`, `objective`, `tasks`, `dropHint` |
| [SettingsScreen](src/game/ui/SettingsScreen.ts) | `isOpen` | `root`, `resume` |
| [WorldInteractionPanel](src/game/ui/WorldInteractionPanel.ts) | — | `root`, `body`, `face`, `reverseFace`, `texture`, `bodyMaterial`, `faceMaterial`, `signature` |
| [WorldLabelsOverlay](src/game/ui/WorldLabelsOverlay.ts) | — | `ammoLabels`, `coreLabel`, `doorPanels`, `turretPanels`, `cleanupPanels`, `turretNotices`, `doorNotices`, `cleanupNotices`, `noticeTime`, `scene`, `workshop` |
| [MobileControls](src/game/ui/mobile/MobileControls.ts) | `root`, `joystick`, `stick`, `fire`, `interact`, `purchase`, `alternate`, `pause` | `actions` |
| [EnemyWaveController](src/game/waves/EnemyWaveController.ts) | `canPurchase`, `status` | `phaseValue`, `waveIndex`, `queued`, `spawnIn`, `batchRemaining`, `phaseIn`, `tracked`, `livingCount`, `waves`, `spawn`, `progression`, `onEnemyDefeated`, `finishAfterLastWave`, `current` |

</details>
