import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const [afterFile, saveAs, beforeFile] = process.argv.slice(2);
if (!afterFile) throw new Error('Pass the measured JSON file, optionally followed by a new Markdown output path');
const load = path => JSON.parse(readFileSync(path, 'utf8'));
const after = load(afterFile);
const referenceFile = {
  1: 'baseline.json', 2: 'before-local-rooms.json', 3: 'three-turrets.json',
  4: 'level-three-wave-15.json', 5: 'level-three-six-turrets.json'
}[after.protocol];
const before = load(beforeFile ?? new URL('../../docs/performance/' + referenceFile, import.meta.url));
const combatLoad = before.runs[0].checks.waveSizes?.[0] ?? 9;

const metrics = [
  ['combatP95', `Кадр при ${combatLoad} зомби, P95`, 'мс'],
  ['combatP50', `Кадр при ${combatLoad} зомби, медиана`, 'мс'],
  ['emptyP95', 'Кадр до волны, P95', 'мс'],
  ['emptyP50', 'Кадр до волны, медиана', 'мс'],
  ['navigationP95', 'Поиск пути за кадр с поиском, P95', 'мс'],
  ['navigationMax', 'Поиск пути за кадр, максимум', 'мс'],
  ['doorP95', 'Удары по дверям за кадр с ударом, P95', 'мс'],
  ['spawnP50', 'Создание одного зомби в волне, медиана', 'мс'],
  ['renderP50', `Вызов scene.render при ${combatLoad} зомби, медиана`, 'мс'],
  ['hitP50', 'Первое попадание в зомби, медиана', 'мс'],
  ['cullChecks', 'Проверки видимости до завершения очистки 300 → 100', 'шт.'],
  ['blockedRays', 'Проверки преград за один полностью перекрытый поиск', 'шт.'],
  ['debrisP50', `Обновление обломков при ${combatLoad} зомби, медиана`, 'мс'],
  ['uiP50', `Интерфейс при ${combatLoad} зомби, медиана`, 'мс']
];

function median(values) {
  return [...values].sort((a, b) => a - b)[1];
}

function validate(report) {
  if (report.runs?.length !== 3) throw new Error('Expected three completed runs');
  for (const run of report.runs) {
    if (run.load.emptyFrames !== 60 || run.load.combatFrames !== 65 || run.load.spawns !== combatLoad ||
        !run.load.doorImpactFrames || !run.checks?.returnedToMenu ||
        !isDeepStrictEqual(run.checks, before.runs[0].checks))
      throw new Error('Gameplay checks or sample size differ from the baseline');
    for (const [key] of metrics) {
      if (!Number.isFinite(run.metrics[key]) || run.metrics[key] < 0)
        throw new Error('Invalid measurement: ' + key);
    }
  }
}

function environment(report) {
  const { browser, ...machine } = report.environment;
  const brands = Array.isArray(browser) ? browser.map(b => b.brand + ' ' + b.version).sort() : browser;
  return { ...machine, browser: brands };
}

function revision(report) {
  return report.revision.slice(0, 8) + (report.gameFilesChanged ? ' с локальными изменениями' : '') +
    ' (сборка ' + report.builtGameHash.slice(0, 12) + ')';
}

function range(report, section, key) {
  const values = report.runs.map(run => run[section][key]);
  return format.format(Math.min(...values)) + '–' + format.format(Math.max(...values));
}

validate(before);
validate(after);
if (before.protocol !== after.protocol || before.scenarioHash !== after.scenarioHash || before.seed !== after.seed)
  throw new Error('The workload or measurement protocol differs from the baseline');
const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const signed = number => (number > 0 ? '+' : '') + format.format(number);
const lines = ['# Сравнение производительности', '',
  'Исходная ревизия ' + revision(before) + '. Проверяемая ревизия ' + revision(after) + '.',
  'Каждая колонка содержит медиану трёх прогонов. Отрицательная разница означает снижение.',
  ''];
if (!isDeepStrictEqual(environment(before), environment(after))) {
  lines.push('Условия измерения различаются. Для вывода об ускорении нужен повтор на одинаковом оборудовании и в той же версии браузера.', '');
}
lines.push('| Метрика | До | После | Разница | Изменение |', '|---|---:|---:|---:|---:|');
for (const [key, label, unit] of metrics) {
  const x = median(before.runs.map(r => r.metrics[key]));
  const y = median(after.runs.map(r => r.metrics[key]));
  const percent = x ? signed(100 * (y - x) / x) + ' %' : '—';
  lines.push(`| ${label}, ${unit} | ${format.format(x)} | ${format.format(y)} | ${signed(y - x)} | ${percent} |`);
}
lines.push('', '## Проверки и нагрузка', '',
  `Стартовых турелей в каждом прогоне — ${after.runs[0].checks.thirdLevelTurrets}. Врагов в первой волне — ${combatLoad}. Проверены повреждение двери, закрытие и открытие прохода, попадание ${after.runs[0].checks.intactCellsBeforeHit} → ${after.runs[0].checks.intactCellsAfterHit} ячеек, уборка и выход в меню.`,
  '', '| Показатель по трём прогонам | До | После |', '|---|---:|---:|');
lines.push(`| Боевой P95 по отдельным прогонам, мс | ${range(before, 'metrics', 'combatP95')} | ${range(after, 'metrics', 'combatP95')} |`);
for (const [key, label] of [['frames', 'Всего кадров'], ['doorImpactFrames', 'Кадры с ударом по двери'],
  ['navigationCalls', 'Запросы пути'], ['debrisMin', 'Минимум обломков в боевой выборке'], ['debrisMax', 'Максимум обломков в боевой выборке']]) {
  lines.push(`| ${label} | ${range(before, 'load', key)} | ${range(after, 'load', key)} |`);
}
const result = lines.join('\n') + '\n';
if (saveAs) writeFileSync(saveAs, result, {flag:'wx'});
console.log(result);
