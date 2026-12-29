// node tools/render-cozy-door.mjs
// Foley sources and credits: art/audio/soft/README.md. No runtime synthesis.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { wav } from './stereo-wav.mjs';

const rate = 48000;
const frames = seconds => Math.round(rate * seconds);
const tau = 2 * Math.PI;
const ease = t => .5 - .5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));
const stereo = seconds => [new Float64Array(frames(seconds)), new Float64Array(frames(seconds))];
const slide = .45; // SlidingDoor.slideDurationSeconds
const takes = [
  { motor: 173, drive: .024, air: 1, weight: .85, pitch: 1, sparkle: 0 },
  { motor: 227, drive: .019, air: .84, weight: .68, pitch: 1.16, sparkle: .042 },
  { motor: 124, drive: .039, air: .81, weight: 1.1, pitch: .82, sparkle: 0 }
];

// Band-pass with moving centre frequency for air escaping through a widening seal.
function band() {
  let low = 0, middle = 0;
  return (input, hz, q) => {
    const g = Math.tan(Math.PI * hz / rate);
    const v = (middle + g * (input - low)) / (1 + g * (g + 1 / q));
    middle = 2 * v - middle;
    low += 2 * g * v;
    return v / q;
  };
}

function render(k) {
  const { motor, drive, air, weight, pitch, sparkle } = takes[k];
  const mix = stereo(.88);
  let seed = 1208 + k;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648) - 1;
  function layer(start, length, voice) {
    const offset = frames(start), count = frames(length);
    for (let i = 0; i < count; ++i) {
      const [x, pan = 0] = voice(i / rate, i / count);
      const v = x * ease(i / 48) * ease((count - i) / 480);
      mix[0][offset + i] += v * Math.sqrt(1 - pan);
      mix[1][offset + i] += v * Math.sqrt(1 + pan);
    }
  }
  function foley(name, start, gain, speed, pan = 0, cutoff = 4200) {
    const file = readFileSync(new URL('../art/audio/soft/' + name + '.wav', import.meta.url));
    const data = new Int16Array(file.buffer, file.byteOffset + 44, (file.length - 44) / 2);
    const peak = data.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    const first = Math.max(0, data.findIndex(x => Math.abs(x) > peak * .025) - 48);
    const step = file.readUInt32LE(24) * speed;
    const b = 1 - Math.exp(-tau * cutoff / rate);
    let a = 0, c = 0;
    layer(start, Math.min(.86 - start, (data.length - first - 2) / step), t => {
      const pos = first + t * step, i = Math.floor(pos);
      const x = data[i] + (pos - i) * (data[i + 1] - data[i]);
      a += b * (x / peak - a);
      c += b * (a - c);
      return [c * gain, pan];
    });
  }

  // The latch releases in the centre. Two padded catches engage slightly apart.
  foley('impactSoft_medium_00' + k, 0, .17, 1.34 * pitch);
  foley('footstep_concrete_001', .024, .13, .87 * pitch);
  foley(['pop4', 'pop3', 'pop2'][k], .034, .13, .72 * pitch);
  const vent = band();
  layer(.03, .235, (t, u) => [
    .18 * air * vent(noise(), 2250 * (1 - u) ** 2 + 590, 1.35) * ease(t / .036) * (1 - u) ** 2
  ]);
  for (const side of [-1, 1]) {
    const right = side > 0;
    const begin = right ? .046 : .032;
    const stop = slide + (right ? .011 : -.009);
    const wind = band(), rail = band(), body = band(), seal = band();
    let phase = right ? .7 : 0, tread = 0;
    foley(right ? 'cloth2' : 'cloth3', begin, .095, .73 * pitch, side * .52, 3000);
    layer(begin, stop - begin, (t, u) => {
      const speed = ease(u / .32) * ease((1 - u) / .37);
      const pan = side * (.08 + .72 * ease(u));
      const hum = motor * (right ? 1.022 : .985) * (.67 + .27 * speed + .45 * ease(u * 1.5));
      phase += tau * hum / rate;
      tread += tau * (24 + 31 * speed) / rate;
      const motorTone = Math.sin(phase) + .43 * Math.sin(2 * phase) + .18 * Math.sin(3 * phase);
      const roller = rail(noise(), 480 + 430 * speed, 2.8) * (1 + .26 * Math.sin(tread));
      const whoosh = wind(noise(), 450 + 1450 * ease(u) + 290 * speed, 1.65);
      const glide = seal(noise(), (390 + 1050 * ease(u * 1.15)) * pitch, 5);
      const rumble = body(noise(), 195 + 180 * speed, 1.6);
      return [Math.sqrt(speed) * (drive * motorTone + air * (.19 * whoosh + .38 * glide)
        + weight * (.14 * roller + .24 * rumble)), pan];
    });
    foley('footstep_carpet_00' + (right ? 1 : 0), stop - .005, .17, pitch, side * .74);
    foley('impactSoft_heavy_00' + (right ? 2 : 1), stop, .12 * weight, 1.23 * pitch, side * .66, 2400);
    foley('impactSoft_medium_002', stop + .033, .115, 1.4 * pitch, side * .68);
  }
  // A low rubbery rebound and, on the second take only, a soft rising confirmation.
  layer(slide, .21, t => [
    weight * .097 * Math.sin(tau * (114 * t + 1.62 * (1 - Math.exp(-51 * t)))) * Math.exp(-26 * t)
  ]);
  if (sparkle) {
    for (const [at, hz] of [[.386, 523.25], [.452, 784]]) {
      layer(at, .32, t => [sparkle * ease(t / .011) * Math.exp(-14 * t)
        * (Math.sin(tau * hz * t) + .22 * Math.sin(tau * hz * 2.01 * t))]);
    }
  }

  // Diffuse, short cabin reflections. Keep the centre solid on mono speakers.
  const out = stereo(.88);
  let meanSquare = 0, peak = 0;
  for (const ch of [0, 1]) {
    let bass = 0, reflection = 0;
    const taps = Array.from({length: 48}, (_, i) => {
      const delay = .009 + .0047 * i + .002 * noise();
      return [frames(delay), .125 * Math.exp(-delay * 15) * noise()];
    });
    for (let i = 0; i < out[ch].length; i++) {
      let echo = 0;
      for (const [delay, gain] of taps) {
        if (delay > i) break;
        echo += gain * mix[1 - ch][i - delay];
      }
      reflection += .35 * (echo - reflection);
      const x = mix[ch][i] + reflection;
      bass += .0055 * (x - bass);
      const y = Math.tanh((x - bass) * 2.2) * ease((out[ch].length - 1 - i) / frames(.08));
      out[ch][i] = y;
      peak = Math.max(peak, Math.abs(y));
      if (i < frames(.55)) meanSquare += y * y / (2 * frames(.55));
    }
  }
  const gain = Math.min(.84 / peak, .125 / Math.sqrt(meanSquare));
  return out.map(channel => channel.map(x => x * gain));
}

const directory = new URL('../public/assets/audio/test/cozy/', import.meta.url);
mkdirSync(directory, { recursive: true });
const reel = stereo(3.55);
for (let i = 0; i < takes.length; ++i) {
  const sound = render(i);
  writeFileSync(new URL('open-' + (i + 1) + '.wav', directory), wav(sound, rate));
  sound.forEach((channel, ch) => reel[ch].set(channel, frames(.12 + 1.2 * i)));
}
writeFileSync(new URL('../docs/previews/cozy-door.wav', import.meta.url), wav(reel, rate));
