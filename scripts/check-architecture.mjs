import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
const project = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const modules = new Set(project.fileNames.filter(file => !file.endsWith('.d.ts')).map(file => path.resolve(file)));
const visited = new Set();
const active = new Set();
const errors = [];
const label = file => path.relative(root, file).split(path.sep).join('/');

function visit(file, trail) {
  if (active.has(file)) {
    errors.push('Import cycle: ' + [...trail.slice(trail.indexOf(file)), file].map(label).join(' -> '));
    return;
  }
  if (visited.has(file)) return;
  visited.add(file);
  active.add(file);
  const imports = ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles;
  for (const {fileName} of imports) {
    const resolved = ts.resolveModuleName(fileName, file, project.options, ts.sys).resolvedModule;
    if (resolved && modules.has(path.resolve(resolved.resolvedFileName))) {
      visit(path.resolve(resolved.resolvedFileName), [...trail, file]);
    }
  }
  active.delete(file);
}

visit(path.resolve('src/main.ts'), []);
for (const file of modules) {
  if (!visited.has(file)) errors.push('Unreachable from src/main.ts: ' + label(file));
}
for (const name of ['AGENTS.md', 'TASKS.md', 'docs/performance/README.md']) {
  const guide = readFileSync(name, 'utf8');
  for (const [, target] of guide.matchAll(/\]\(((?![a-z]+:|#)[^()#\s]+)\)/g)) {
    if (!existsSync(path.resolve(path.dirname(name), target))) errors.push('Missing ' + name + ' target: ' + target);
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Checked ${modules.size} reachable modules, import cycles and local project guide links.`);
}
