// Run from the repository root with node tools/render-vacuum.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { wav } from './stereo-wav.mjs';

const rate = 48000;
const frames = seconds => Math.round(seconds * rate);
const target = 'public/assets/audio/vacuum';
mkdirSync(target, { recursive: true });
mkdirSync('docs/previews', { recursive: true });

function cut(file, from, until, fadeIn, fadeOut) {
  const raw = readFileSync(file);
  if (raw.readUInt32LE(24) !== rate || raw.readUInt16LE(22) !== 2 ||
      raw.readUInt16LE(34) !== 16 || raw.toString('ascii', 36, 40) !== 'data') throw Error(file);
  return [0, 1].map(ch => {
    const data = new Float64Array(frames(until - from));
    let smooth = 0;
    for (let i = 0; i < data.length; i++) {
      const sample = raw.readInt16LE(44 + 4 * (frames(from) + i) + 2 * ch) / 32768;
      smooth += 0.46 * (sample - smooth);
      const remaining = data.length - i - 1;
      data[i] = smooth * Math.min(1, i / frames(fadeIn), fadeOut ? remaining / frames(fadeOut) : 1);
    }
    return data;
  });
}

const motor = 'art/audio/vacuum/music-4.2s-e25214ad1226.wav';
const loop = frames(1);
const period = 144;
const loopLength = period * 300;
const start = cut(motor, 0.515, 0.515 + (loop + loopLength) / rate, 0.025, 0);
const stop = cut(motor, 2.88, 3.6, 0.045, 0.05);
const pickup = cut('art/audio/vacuum/music-1.9s-7145c397adeb.wav', 0.16, 0.375, 0.006, 0.035);
// The recording settles at ~333 Hz. Average phase-aligned cycles to keep the
// motor timbre without repeating the recording's low-frequency flutter.
const transition = frames(0.085);
function motorCycle(channel) {
  const cycle = new Float64Array(period);
  const center = loop - Math.round(transition / 2);
  const radius = period * 16;
  for (let i = center - radius; i < center + radius; i++) {
    const weight = 1 + Math.cos(Math.PI * (i - center) / radius);
    cycle[i % period] += channel[i] * weight;
  }
  const rms = Math.sqrt(cycle.reduce((sum, v) => sum + v * v, 0) / period);
  return cycle.map(v => v * 0.045 / rms);
}

// Keep the soft air from the take, filtering out the moving motor pitch.
function airflow(channel) {
  const air = channel.slice();
  for (let pass = 0; pass < 5; pass++) {
    let low = 0;
    for (let i = 0; i < air.length; i++) {
      low += 0.155 * (air[i] - low);
      air[i] -= low;
    }
  }
  let low = 0;
  for (let i = 0; i < air.length; i++) {
    low += 0.25 * (air[i] - low);
    air[i] = low;
  }
  const overlap = frames(0.12);
  for (let i = 0; i < overlap; i++) {
    const j = air.length - overlap + i;
    const a = i / overlap * Math.PI / 2;
    air[j] = air[j] * Math.cos(a) + air[j - loopLength] * Math.sin(a);
  }
  // Match the level across the seam using a wrapping RMS window.
  const window = frames(0.035);
  const power = new Float64Array(air.length + window + 1);
  for (let i = 0; i < power.length - 1; i++) {
    power[i + 1] = power[i] + air[i < air.length ? i : i - loopLength] ** 2;
  }
  for (let i = window; i < air.length; i++) {
    const rms = Math.sqrt((power[i + window] - power[i - window]) / (2 * window));
    air[i] *= 0.0045 / rms;
  }
  return air;
}

function fade(i, length) {
  return (1 + Math.cos(Math.PI * Math.min(1, Math.max(0, loop - i) / length))) / 2;
}

for (const channel of start) {
  const tone = motorCycle(channel);
  const air = airflow(channel);
  for (let i = frames(0.6); i < channel.length; i++) {
    const blend = fade(i, transition);
    channel[i] = channel[i] * (1 - blend) + tone[i % period] * blend + air[i] * fade(i, frames(0.4));
  }
}
for (const [name, clip] of Object.entries({start, stop, pickup})) {
  writeFileSync(target + '/' + name + '.wav', wav(clip, rate));
}

// Audition several seconds of the bare loop without the debris or shutdown sounds.
const held = start.map(channel => Float64Array.from({ length: frames(5) }, (_, i) =>
  channel[i < loop ? i : loop + (i - loop) % loopLength] * Math.min(1, (frames(5) - i) / frames(0.06))));
writeFileSync('docs/previews/vacuum-hum.wav', wav(held, rate));

const release = frames(3.55);
const demo = held.map((channel, ch) => {
  const mix = new Float64Array(release + stop[ch].length);
  for (let i = 0; i < release + frames(0.06); i++) {
    mix[i] = channel[i] * 0.5 * Math.exp(-Math.max(0, i - release) / frames(0.012));
  }
  for (const [at, pitch] of [[0.56, 1], [0.83, 1.12], [1.32, 0.92], [1.63, 1.05], [1.78, 0.97], [2.91, 1]]) {
    for (let i = 0; i * pitch < pickup[ch].length; i++) {
      mix[frames(at) + i] += pickup[ch][Math.floor(i * pitch)] * 0.52;
    }
  }
  stop[ch].forEach((v, i) => { mix[release + i] += v * 0.78; });
  return mix;
});
writeFileSync('docs/previews/vacuum.wav', wav(demo, rate));
