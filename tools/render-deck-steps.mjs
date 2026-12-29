// node tools/render-deck-steps.mjs
// Source recordings and credits: art/audio/soft/README.md
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { wav } from './stereo-wav.mjs';

const rate = 32000;
const frames = sec => Math.round(rate * sec);
const tau = 2 * Math.PI;
const fade = x => .5 - .5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
const count = 12;
const length = frames(count * .315); // Audition tempo, 315 ms between contacts.
const directory = new URL('../public/assets/audio/test/cozy/', import.meta.url);
const bank = new Map();
function sample(name) {
  if (!bank.has(name)) {
    const file = readFileSync(new URL('../art/audio/soft/' + name + '.wav', import.meta.url));
    if (file.readUInt32LE(24) !== rate || file.readUInt16LE(22) !== 1 ||
        file.readUInt16LE(34) !== 16 || file.toString('ascii', 36, 40) !== 'data') throw Error(name);
    const pcm = new Int16Array(file.buffer, file.byteOffset + 44, (file.length - 44) / 2);
    const peak = pcm.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    const start = Math.max(0, pcm.findIndex(v => Math.abs(v) > peak * .025) - 48);
    bank.set(name, Float32Array.from(pcm.subarray(start), x => x / peak));
  }
  return bank.get(name);
}

const styles = [
  // Soft soles, panelled deck, springy boots.
  { sole: .29, heel: .13, plate: .018, weight: .062, suit: .41, pitch: 1.08, rubber: 0 },
  { sole: .14, heel: .28, plate: .085, weight: .107, suit: .23, pitch: .92, rubber: 0 },
  { sole: .128, heel: .117, plate: .026, weight: .07, suit: .23, pitch: 1.19, rubber: .29, trebleDb: -3.5 }
];

function trebleShelf(channel, hz, db) {
  const g = Math.tan(Math.PI * hz / rate);
  const blend = g / (1 + g);
  const gain = 10 ** (db / 20);
  const out = new Float64Array(channel.length);
  let state = 0;
  // Prime the shelf with the loop tail to keep the seam smooth.
  for (let i = -frames(.02); i < channel.length; ++i) {
    const sample = channel[i < 0 ? channel.length + i : i];
    const low = state + blend * (sample - state);
    state = 2 * low - state;
    if (i >= 0) out[i] = low + gain * (sample - low);
  }
  return out;
}

function render(style, seed) {
  const { sole, heel, plate, weight, suit, pitch, rubber } = style;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const vary = spread => 1 + (2 * random() - 1) * spread;
  const mix = [new Float64Array(length), new Float64Array(length)];
  for (let step = 0; step < count; ++step) {
    const foot = step % 2 ? 1 : -1;
    const pan = foot * .21 * vary(.15);
    const force = vary(.075) * (1 - foot * .028);
    const speed = pitch * vary(.067) * (1 + foot * .03);
    const at = Math.round(length * (step + .18) / count) + frames((random() - .5) * .012);
    // Wrap scuffs and reflections around the seam instead of cutting the last footfall.
    function layer(offset, duration, volume, voice) {
      const start = at + frames(offset);
      const n = frames(duration);
      for (let i = 0; i < n; ++i) {
        const x = force * volume * voice(i / rate) * fade(i / 20) * fade((n - i) / 260);
        const index = (length + start + i) % length;
        mix[0][index] += x * Math.sqrt(1 - pan);
        mix[1][index] += x * Math.sqrt(1 + pan);
      }
    }
    function play(name, offset, volume, ratio, cutoff, duration = .16, skip = 0) {
      const source = sample(name);
      const start = frames(skip);
      const factor = speed * ratio;
      const b = 1 - Math.exp(-tau * cutoff / rate);
      let a = 0, c = 0;
      layer(offset, Math.min(duration, (source.length - start - 2) / (rate * factor)), volume, t => {
        const pos = start + t * rate * factor;
        const i = Math.floor(pos);
        const x = source[i] + (pos - i) * (source[i + 1] - source[i]);
        a += b * (x - a);
        c += b * (a - c);
        return c;
      });
    }
    const a = [0, 2, 1, 0, 2, 1, 2, 0, 1, 2, 0, 1][step];
    const b = (a + (foot > 0 ? 1 : 2)) % 3;
    const toe = .055 * vary(.25);
    play('cloth' + (b + 1), -.061, suit * vary(.28), 1.06, 4600, .14, .008);
    play('footstep_concrete_00' + a, 0, heel, .93, 5000);
    play('footstep_carpet_00' + b, .005, sole * [.98, .74, 1.23][b], .88, 3300);
    play('impactSoft_medium_00' + a, toe, .079, 1.22, 2000);
    play('footstep_concrete_00' + b, toe + .004, heel * .49, 1.14, 3750);
    play('cloth' + (a + 1), .091, suit * .41, 1.14, 3100, .105, .032);
    if (rubber) play(['pop7', 'pop1', 'pop4'][a], .021, rubber, .83, 3700);
    if (plate > .08) play('bookFlip3', toe, .13 * vary(.36), 1.43, 4700, .082);

    // Short, damped panel resonances. The low thud follows the heel, the plate stays in tune.
    layer(.002, .173, weight, t => Math.sin(tau * (101 * t * speed + .77 * (1 - Math.exp(-82 * t))))
      * Math.exp(-42 * t) * fade(t / .004));
    for (const [hz, gain, decay] of [[245, .67, 37], [391, .62, 33], [674, .515, 34], [1160, .38, 51]]) {
      const f = hz * (1 + foot * .032) * vary(.02);
      layer(.006, .18, plate * gain * vary(.31), t =>
        Math.sin(tau * f * t) * Math.exp(-decay * t) * fade(t / .002));
    }
  }
  let peak = 0, energy = 0;
  const output = mix.map((input, ch) => {
    const taps = Array.from({length: 33}, (_, i) => {
      const delay = .009 + .0042 * i + random() * .004;
      return [frames(delay), (2 * random() - 1) * .11 * Math.exp(-delay * 21)];
    });
    let reflection = 0, bass = 0;
    const out = new Float64Array(length);
    // Warm up both filters on the preceding tail so the same state carries across frame zero.
    for (let i = -frames(.2); i < length; ++i) {
      let echo = 0;
      for (const [delay, gain] of taps) echo += gain * mix[1 - ch][(i - delay + length) % length];
      reflection += .37 * (echo - reflection);
      const v = input[(i + length) % length] + reflection;
      bass += .009 * (v - bass);
      if (i < 0) continue;
      out[i] = Math.tanh((v - bass) * 2.6);
      peak = Math.max(peak, Math.abs(out[i]));
      energy += out[i] ** 2;
    }
    return out;
  });
  const gain = Math.min(.8 / peak, .078 / Math.sqrt(energy / (2 * length)));
  return output.map(channel => channel.map(x => x * gain));
}

mkdirSync(directory, { recursive: true });
const gap = frames(.6);
const reel = [0, 1].map(() => new Float64Array(length * styles.length + gap * (styles.length - 1)));
styles.forEach((style, index) => {
  const original = render(style, 173 + index);
  const loop = style.trebleDb ? original.map(ch => trebleShelf(ch, 2400, style.trebleDb)) : original;
  if (style.trebleDb) {
    const comparison = original.map((channel, ch) => {
      const pair = new Float64Array(length * 2 + gap);
      pair.set(channel);
      pair.set(loop[ch], length + gap);
      return pair;
    });
    writeFileSync(new URL(`../docs/previews/step-${index + 1}-comparison.wav`, import.meta.url), wav(comparison, rate));
  }
  writeFileSync(new URL('step-' + (index + 1) + '.wav', directory), wav(loop, rate));
  loop.forEach((channel, ch) => reel[ch].set(channel, index * (length + gap)));
});
writeFileSync(new URL('../docs/previews/deck-steps.wav', import.meta.url), wav(reel, rate));
