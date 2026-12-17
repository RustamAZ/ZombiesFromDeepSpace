// node tools/render-game-audio.mjs --demo
// Source credits and preprocessing are in art/audio/soft/README.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const rate = 32000;
const tau = 2 * Math.PI;
const directory = new URL('../public/assets/audio/test/soft/', import.meta.url);
mkdirSync(directory, { recursive: true });
const cache = new Map();
const clamp = x => Math.min(1, Math.max(0, x));
const frames = t => Math.round(t * rate);
const fade = x => .5 - .5 * Math.cos(Math.PI * clamp(x));

function sample(name) {
  if (cache.has(name)) return cache.get(name);
  const bytes = readFileSync(new URL('../art/audio/soft/' + name + '.wav', import.meta.url));
  if (bytes.toString('ascii', 36, 40) !== 'data' || bytes.readUInt32LE(24) !== rate ||
      bytes.readUInt16LE(22) !== 1 || bytes.readUInt16LE(34) !== 16) throw Error('Unexpected format ' + name);
  const raw = new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 2);
  const peak = raw.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  const active = v => Math.abs(v) > peak * .025;
  const first = Math.max(0, raw.findIndex(active) - frames(.004));
  const last = raw.findLastIndex(active) + frames(.045);
  const mono = Float32Array.from(raw.subarray(first, last), v => v / peak);
  cache.set(name, mono);
  return mono;
}

// Filter before speeding up a layer so paper rustles don't alias.
function lowpass(data, hz) {
  const b = 1 - Math.exp(-tau * hz / rate);
  let u = 0, v = 0;
  return data.map(x => {
    u += b * (x - u);
    v += b * (u - v);
    return v;
  });
}

class Mix {
  constructor(seconds, seed) {
    this.data = new Float32Array(frames(seconds));
    this.seed = seed;
  }
  noise() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }
  // Pitch follows a curve through the recording. Each layer has its own fades.
  layer(name, at, volume, speed = 1, options = {}) {
    const { end = speed, offset = 0, length = Infinity, cutoff = 5700, reverse = false } = options;
    const source = lowpass(sample(name), cutoff / Math.max(1, speed, end));
    const begin = frames(offset);
    const count = Math.min(source.length - begin, frames(length));
    if (count < 2) throw Error('Empty cut ' + name);
    const start = frames(at);
    const duration = Math.round(count * 2 / (speed + end));
    for (let i = 0; i < duration && start + i < this.data.length; i++) {
      const t = i / duration;
      const pos = (speed * t + (end - speed) * .5 * t * t) * duration;
      const index = Math.min(count - 1, Math.max(0, reverse ? count - 1 - pos : pos));
      const j = Math.floor(index);
      const a = source[begin + j], b = source[begin + Math.min(j + 1, count - 1)];
      const envelope = fade(i / 48) * fade((duration - i) / Math.min(700, duration * .2));
      this.data[start + i] += volume * envelope * (a + (b - a) * (index - j));
    }
  }
  // Breath-like airflow for seals, suction and the short puff behind a shot.
  air(at, length, volume, hz, endHz, attack = .2) {
    let high = 0, low = 0;
    const start = frames(at), count = frames(length);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const freq = hz + (endHz - hz) * t;
      high += (1 - Math.exp(-tau * freq / rate)) * (this.noise() - high);
      low += (1 - Math.exp(-tau * freq * .25 / rate)) * (high - low);
      const env = fade(t / attack) * fade((1 - t) / (1 - attack));
      this.data[start + i] += volume * env * (high - low);
    }
  }
  finish(level) {
    // Smooth peaks and remove sub-bass, leaving the space between events dry.
    const result = lowpass(this.data, 5000);
    let bass = 0, peak = 0, sum = 0, maxEnergy = 0;
    const window = frames(.065);
    for (let i = 0; i < result.length; i++) {
      bass += .009 * (result[i] - bass);
      const env = fade((result.length - 1 - i) / frames(.032));
      const x = result[i] = Math.tanh((result[i] - bass) * 1.65) * env;
      peak = Math.max(peak, Math.abs(x));
      sum += x * x - (result[i - window] || 0) ** 2;
      maxEnergy = Math.max(sum, maxEnergy);
    }
    const gain = Math.min(.76 / peak, level / Math.sqrt(maxEnergy / window));
    return result.map(x => x * gain);
  }
}

function door(k, closing) {
  const m = new Mix(.9, 511 + k + Number(closing));
  const time = [.51, .54, .49][k];
  m.layer('impactSoft_medium_00' + k, 0, closing ? .26 : .49, 1.22);
  m.layer('pop' + [4, 8, 1][k], .026, closing ? .08 : .27, .61, { end: .35 });
  m.layer('cloth' + (k + 1), .042, .42, .85, { reverse: closing });
  m.air(.015, time, .77, closing ? 830 : 2300, closing ? 1850 : 490, closing ? .64 : .21);
  m.layer('bookFlip' + (k + 1), .07, .27, .72, { cutoff: 3600, reverse: !closing });
  m.layer('impactPunch_medium_00' + k, time, closing ? .65 : .41, .81);
  m.layer('impactSoft_heavy_00' + k, time + .009, closing ? .63 : .22, 1.15);
  if (closing) m.layer('footstep_carpet_00' + k, time + .077, .37, .88);
  return m.finish(.168);
}

function step(k) {
  const m = new Mix(.27, k);
  m.layer('footstep_carpet_00' + k, .001, .75, .88);
  m.layer('footstep_concrete_00' + k, .008, .35, 1.05);
  m.layer('cloth' + (k + 1), 0, .23, 1.43, { length: .3 });
  m.layer('footstep_carpet_00' + ((k + 1) % 3), [.057, .044, .064][k], .32, 1.14);
  m.air(.018, .118, .14, 2200, 670);
  return m.finish(.127);
}

function vacuum(k) {
  const m = new Mix(2.51, 891 + k);
  m.air(.002, 2.28, .51, 450, 870, .36);
  m.air(.1, 2.16, .29, 1300, 510, .78);
  const bits = [[.38, .59, 1.03, 1.16, 1.81], [.42, .8, .97, 1.51, 1.76, 1.89],
    [.34, .68, 1.34, 1.5, 1.66, 2.01]][k];
  let phase = 0;
  for (let i = 0; i < frames(2.34); i++) {
    const t = i / rate;
    const power = fade(t / .24) * fade((2.34 - t) / .34);
    const load = bits.reduce((a, at) => a + Math.exp(-(((t - at) / .067) ** 2)), 0);
    phase += tau / rate * (81 + 74 * power - 19 * load + 1.4 * Math.sin(t * 19));
    m.data[i] += power * (.046 * Math.sin(phase) + .014 * Math.sin(phase * 2.03));
  }
  bits.forEach((at, i) => {
    const pitch = .58 + m.noise() * .15;
    m.air(at - .15, .16, .38, 510, 1600, .8);
    m.layer('pop' + [8, 1, 4, 3, 7, 9][(i + k) % 6], at, .22, pitch, { end: pitch * 1.45 });
    m.layer('footstep_carpet_00' + (i % 3), at + .022, .17, 1.33);
  });
  m.layer('cloth2', 2.17, .18, .98);
  return m.finish(.14);
}

// Short, rounded arcade shots. The two voices sit in different registers.
function blaster(k, turret) {
  const m = new Mix(turret ? .265 : .43, 320 + k);
  m.layer('impactPunch_medium_00' + k, 0, .51, turret ? 1.63 : .91);
  m.layer('pop' + (turret ? [7, 3, 9] : [1, 8, 4])[k], .003, .42, turret ? .94 : .74,
    { end: turret ? .54 : .39 });
  m.air(0, turret ? .095 : .175, .67, 1750, 330, .13);
  let phase = 0;
  const length = turret ? .116 : .205;
  for (let i = 0; i < frames(length); i++) {
    const t = i / rate, x = t / length;
    const curve = (turret ? 148 : 91) + (turret ? 510 : 393) * Math.exp(-4.3 * x);
    phase += tau / rate * curve * [1, .95, 1.04][k];
    const amp = fade(t / .009) * (1 - x) ** 1.7;
    m.data[i] += amp * (.225 * Math.sin(phase) + .059 * Math.sin(2 * phase));
  }
  if (!turret) {
    m.layer('impactSoft_medium_00' + k, .018, .47, 1.13);
    m.air(.061, .259, .28, 1210, 355);
  }
  return m.finish(turret ? .159 : .19);
}

function player(k) {
  const m = new Mix(.51, 701 + k);
  m.layer('impactSoft_medium_00' + k, 0, .47, 1.31);
  m.layer('cloth' + (k + 1), .004, .36, 1.24);
  m.layer(['hurt_02', 'hurt_03', 'hurt_06'][k], .026, .79, [1.01, 1.12, 1.16][k],
    { end: [.84, .89, 1.02][k] });
  m.air(.119, .23, .21, 1150, 450);
  return m.finish(.182);
}

function zombie(k) {
  const m = new Mix(.6, 841 + k);
  m.layer('impactPunch_medium_00' + k, 0, .5, .82);
  m.layer('slime_000', .016, .24, .68, { offset: [.01, .16, .32][k], length: .148 });
  m.layer(['hurt_04', 'hurt_05', 'hurt_01_0'][k], .021, .8, [.66, .72, .46][k],
    { end: [.54, .58, .34][k], cutoff: 3600 });
  return m.finish(.175);
}

function death(k) {
  const m = new Mix(1.43, 186 + k);
  m.layer('impactSoft_heavy_00' + k, 0, .46, 1.29);
  // A falling squeal, followed by a double bounce, a chuckle or a single splat.
  m.layer('battlecry' + k, .025, [1.46, 1.17, 1.74][k], [.61, .69, .58][k],
    { end: [.32, .36, .28][k], cutoff: 2740 });
  const land = [.9, .8, 1.1][k];
  m.layer('impactPunch_medium_00' + k, land, .41, .79);
  m.layer('slime_000', land + .01, .32, .8, { length: .24 });
  if (k === 0) {
    m.layer('pop4', .995, .35, .59);
    m.layer('pop2', 1.17, .18, .79);
  } else if (k === 1) {
    m.layer('laugh', .88, .43, .73, { length: .275, end: .59 });
  } else {
    m.layer('cloth3', 1.07, .46, 1.24);
    m.layer('pop8', 1.156, .29, .6, { end: .28 });
  }
  return m.finish(.174);
}

const bank = {
  open: k => door(k, false), close: k => door(k, true), step, vacuum,
  blaster: k => blaster(k, false), turret: k => blaster(k, true),
  player, zombie, death
};
const renders = {};
for (const [id, make] of Object.entries(bank)) {
  renders[id] = [];
  for (let k = 0; k < 3; k++) {
    const samples = make(k);
    renders[id].push(samples);
    writeFileSync(new URL(id + '-' + (k + 1) + '.wav', directory), wav(samples));
  }
}

function wav(samples){
  const out=Buffer.alloc(44+samples.length*2);
  out.write('RIFF');
  out.writeUInt32LE(out.length-8,4);
  out.write('WAVEfmt ',8);
  out.writeUInt32LE(16,16);
  out.writeUInt16LE(1,20);
  out.writeUInt16LE(1,22);
  out.writeUInt32LE(rate,24);
  out.writeUInt32LE(rate*2,28);
  out.writeUInt16LE(2,32);
  out.writeUInt16LE(16,34);
  out.write('data',36);
  out.writeUInt32LE(samples.length*2,40);
  samples.forEach((v,i)=>out.writeInt16LE(Math.round(v*32767),44+i*2));
  return out;
}

// A short audition reel outside the game bundle.
if (process.argv.includes('--demo')) {
  const sections = [
    ['open',[1],1], ['close',[2],1], ['step',[1,3,2,1,2,3,2,1],.238],
    ['vacuum',[1],3], ['blaster',[1,3,2],.3], ['turret',[1,2,3,2,1,3],.15],
    ['player',[1,2,3],.725], ['zombie',[1,2,3],.71], ['death',[1,2,3],1.45]
  ];
  const queue=[];
  let start=Math.round(rate*.12), end=0;
  for (const [id,order,gap] of sections) {
    for (const take of order) {
      const samples=renders[id][take-1];
      queue.push({start,samples});
      end=Math.max(end,start+samples.length);
      start+=Math.round(rate*gap);
    }
    start=end+Math.round(.35*rate);
  }
  const mix=new Float32Array(start);
  for (const {start,samples} of queue) {
    for (let i=0;i<samples.length;i++) mix[start+i]+=samples[i];
  }
  const previews=new URL('../docs/previews/',import.meta.url);
  mkdirSync(previews,{recursive:true});
  writeFileSync(new URL('audio-test-soft.wav',previews),wav(mix));
}
