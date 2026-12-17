# Исходники второй версии звуков

Все исходные записи распространяются по [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). В этой папке лежат копии в WAV PCM 16 бит, моно, 32 кГц. Для декодирования использован Web Audio, каналы сведены с равными весами. Имена соответствуют оригиналам, включая суффикс файла `hurt_01_0` на OpenGameArt.

| Автор | Набор | Записи |
| --- | --- | --- |
| EZduzziteh | [Hurt Sound Effects](https://opengameart.org/content/hurt-sound-effects) | hurt_01_0, hurt_02–06 |
| EZduzziteh | [Pop sounds](https://opengameart.org/content/pop-sounds-0) | pop1–4, pop7–9 |
| fvcalderan | [Tiny creatures sounds](https://opengameart.org/content/tiny-creatures-sounds) | battlecry0–2, laugh |
| Kenney | [Impact Sounds](https://kenney.nl/assets/impact-sounds) | footstep_carpet, footstep_concrete, impactSoft_heavy, impactSoft_medium, impactPunch_medium, дубли 000–002 |
| Kenney | [RPG Audio](https://kenney.nl/assets/rpg-audio) | cloth1–3, bookFlip1–3 |
| Kenney | [Sci-fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | slime_000 |

Из корня проекта запусти `node tools/render-game-audio.mjs --demo`. Скрипт обрезает паузы, меняет высоту тона, фильтрует и сводит слои. Готовые эффекты попадают в `public/assets/audio/test/soft/`, а общий пример в `docs/previews/audio-test-soft.wav`. Без флага `--demo` обновляются только отдельные эффекты. Первая версия сохранена в `public/assets/audio/test/` для сравнения на стенде.
