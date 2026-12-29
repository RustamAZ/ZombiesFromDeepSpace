import { spawn, execFileSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, rm, writeFile, lstat } from 'node:fs/promises';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { preview } from 'vite';

const output = process.argv[2];
if (!output || existsSync(output)) throw new Error('Pass a new JSON output path, for example docs/performance/after.json');
const browser = process.env.PERF_BROWSER || [
  process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA
].filter(Boolean).map(base => path.join(base, 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
if (!browser || !existsSync(browser)) throw new Error('Set PERF_BROWSER to an Edge or Chromium executable');

let html = readFileSync('dist/index.html', 'utf8');
const currentEntry = html.match(/src="\.\/(assets\/index-[^"]+\.js)"/)?.[1];
const archived = process.argv[4] ? JSON.parse(readFileSync(process.argv[4], 'utf8')) : undefined;
const buildHash = file => createHash('sha256').update(readFileSync(path.join('dist/assets', file))).digest('hex');
let entryFile = currentEntry;
if (archived) {
  const files = readdirSync('dist/assets');
  const chunk = files.find(file => /^FirstPersonGame-[\w-]+\.js$/.test(file) && buildHash(file) === archived.builtGameHash);
  const index = chunk && files.find(file => /^index-[\w-]+\.js$/.test(file) &&
    readFileSync(path.join('dist/assets', file), 'utf8').includes(chunk));
  if (!index) throw new Error('The saved build from the reference report is missing in dist');
  entryFile = 'assets/' + index;
  html = html.replace('./' + currentEntry, './' + entryFile);
}
const entry = readFileSync(path.join('dist', entryFile), 'utf8');
const gameChunk = entry.match(/FirstPersonGame-[\w-]+\.js/)?.[0];
if (!gameChunk) throw new Error('Cannot locate FirstPersonGame in the production build');
const destruction = process.argv[3] === 'destruction';
const frameDrops = process.argv[3] === 'frame-drops';
const mobileFire = process.argv[3] === 'mobile-autofire';
const roomTest = ['guides','sandbox','repairs','tutorial','campaign','recovery','ship','delivery','storage','greenhouse','cryo','canteen','flight','arcade','stress','visibility','box-drop','reactor-clearance','unstuck','audio-settings','conveyor-audio','combat-audio'].includes(process.argv[3]);
const scenarioName = roomTest || frameDrops || destruction || mobileFire ? process.argv[3] : 'scenario';
const scenario = readFileSync(new URL(`./${scenarioName}.mjs`, import.meta.url), 'utf8');
const seed = 427;
const cases = ['normal', 'no-glow', 'no-profiler', 'no-profiler', 'normal', 'no-glow', 'no-glow', 'no-profiler', 'normal'];
const steps = frameDrops ? cases.length : mobileFire || roomTest ? 1 : 3;
const init = `<script>
localStorage.setItem('kubotseh-profile-v1', JSON.stringify({version:1,tutorialCompleted:${scenarioName!=='tutorial'}}));
let perfSeed=${seed};Math.random=()=>{perfSeed=(Math.imul(perfSeed,1664525)+1013904223)>>>0;return perfSeed/4294967296};
</script>`;
let activeRun;

function pageFor(token) {
  const runner = `<script type="module">
    import { runScenario } from '/__scenario.mjs';
    const send = value => fetch('/__result/${token}', {method:'POST',body:JSON.stringify(value)});
    addEventListener('error', e => send({error:e.message}));
    try { await send({sample:await runScenario('/assets/${gameChunk}')}); }
    catch (e) { await send({error:e.stack || String(e)}); }
  </script>`;
  return html.replace('<head>', '<head>'+init).replace('</body>', ['first','second','third'].map(id=>'<button hidden id="start-'+id+'-level"></button>').join('')+runner+'</body>');
}

const server = await preview({
  logLevel: 'error', preview: { host: '127.0.0.1', port: 0, open: false },
  plugins: [{
    name: 'local-performance-runner',
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/' && activeRun && url.searchParams.get('sample') === activeRun.token) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(pageFor(activeRun.token));
        } else if (url.pathname === '/__scenario.mjs') {
          res.setHeader('Content-Type', 'text/javascript');
          res.end(scenario);
        } else if (activeRun && req.method === 'POST' && url.pathname === '/__result/' + activeRun.token) {
          const run = activeRun;
          try {
            let body = '';
            for await (const chunk of req) {
              body += chunk;
            if (body.length > 32_768) throw new Error('Invalid result size');
            }
            const result = JSON.parse(body);
            res.end('ok');
            if (result.error) run.reject(new Error(result.error));
            else run.resolve(result.sample);
          } catch (error) { res.statusCode = 400; res.end(); run.reject(error); }
        } else next();
      });
    }
  }]
});

async function run(index) {
  const profileDir = await mkdtemp(path.join(os.tmpdir(), 'kubotseh-perf-'));
  const token = randomUUID();
  const sample = new Promise((resolve, reject) => { activeRun = {token, resolve, reject}; });
  const query = new URLSearchParams({ sample: token });
  if (frameDrops) {
    query.set('case', cases[index]);
    query.set('perf', cases[index] === 'no-profiler' ? 'off' : 'visible');
  } else query.set('perf', 'hidden');
  const url = `http://127.0.0.1:${server.httpServer.address().port}/?${query}`;
  const child = spawn(browser, ['--headless=new', '--no-first-run', '--disable-extensions',
    '--disable-background-networking', '--disable-sync', '--force-device-scale-factor=1',
    ...(frameDrops ? ['--window-size=1240,820'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=640,480']),
    '--user-data-dir='+profileDir, url], { windowsHide: true, stdio: 'ignore' });
  const exited = once(child, 'exit');
  const timeout = setTimeout(() => activeRun?.reject(new Error('Timed out while measuring the level')), 150_000);
  try {
    return await Promise.race([sample, exited.then(([code]) => { throw new Error('Browser exited early: ' + code); })]);
  } finally {
    clearTimeout(timeout);
    activeRun = undefined;
    child.kill();
    await exited.catch(() => {});
    if (path.dirname(profileDir) === path.resolve(os.tmpdir()) && !(await lstat(profileDir)).isSymbolicLink())
      await rm(profileDir, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
  }
}

try {
  const runs = [];
  let browserEnvironment;
  for (let i = 0; i < steps; i++) {
    console.log(`Measuring run ${i+1}/${steps}`);
    const { environment, metrics, load, checks } = await run(i);
    browserEnvironment = environment;
    runs.push({ metrics, load, checks });
  }
  const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
  const report = {
    capturedAt: new Date().toISOString(), protocol: roomTest ? scenarioName+'-1' : mobileFire ? 'mobile-autofire-1' : frameDrops ? 'frame-drops-2' : destruction ? 2 : 5, seed, scenarioHash: createHash('sha256').update(scenario).digest('hex'),
    revision: archived?.revision ?? git('rev-parse', 'HEAD'),
    gameFilesChanged: archived?.gameFilesChanged ?? Boolean(git('status', '--porcelain', '--', 'src', 'public', 'vite.config.ts', 'package-lock.json')),
    builtGameHash: buildHash(gameChunk),
    environment: { ...browserEnvironment, cpu: os.cpus()[0].model, platform: os.platform(), arch: os.arch(), osRelease: os.release(), node: process.version },
    runs
  };
  await writeFile(output, JSON.stringify(report, null, 2)+'\n', {flag:'wx'});
  console.log('Saved '+output);
} finally {
  await server.close();
}
