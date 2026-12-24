import { VertexData } from '@babylonjs/core';
import alphabet from './signGlyphs.json';

// Rubik ExtraBold outlines from tools/signs/build.mjs. Cap height = 1000 units.
// Each vertex stores x, y and the outward bevel offset in hundredths of a unit.
type Glyph = typeof alphabet.A;
const tracking = 112;
const lineWidth = 2.12;

export function bubbleLetters(title: string, subtitle: string, outward: number): VertexData {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];

  function line(text: string, baseline: number, height: number) {
    const letters = Array.from(text, char => alphabet[char as keyof typeof alphabet] as Glyph | undefined);
    const width = letters.reduce((sum, g) => sum + (g?.width ?? 320) + tracking, -tracking);
    const sx = Math.min(height * .00102, lineWidth / width);
    const sy = height / 1000;
    let left = -width * sx / 2;

    for (const glyph of letters) {
      if (!glyph) { left += (320 + tracking) * sx; continue; }
      const { points, ends, triangles } = glyph;
      const count = points.length / 4;
      const start = positions.length / 3;
      // From the wall towards the player: red border, gold bevel and face.
      const layer = (offset: number, drop: number, depth: number, bottom: number, top: number) => {
        for (let i = 0; i < points.length; i += 4) {
          const x = points[i], y = points[i+1], nx = points[i+2], ny = points[i+3];
          positions.push(left + (x + nx * offset) * sx, baseline + (y + ny * offset - drop) * sy,
            outward * depth * height);
          const t = Math.max(0, Math.min(1, y / 1000));
          for (const shift of [16,8,0]) {
            colors.push((((bottom >> shift) & 255) * (1-t) + ((top >> shift) & 255) * t) / 255);
          }
          colors.push(1);
        }
      };
      layer(.23, 100, 0, 0x800822, 0xde1313);
      layer(.15, 24, .167, 0xd9100a, 0xff4020);
      layer(0, 0, .185, 0xffc408, 0xffef42);

      let first = 0;
      for (const end of ends) {
        for (let i = first; i < end; i++) {
          const next = i + 1 === end ? first : i + 1;
          for (let band = 0; band < 2; band++) {
            const base = start + band * count;
            const a = base + i, b = base + next;
            indices.push(a,b,b+count, a,b+count,a+count);
          }
        }
        first = end;
      }
      for (const index of triangles) indices.push(start + 2 * count + index);
      left += (glyph.width + tracking) * sx;
    }
  }

  if (subtitle) {
    line(title, .043, .176);
    line(subtitle, -.219, .178);
  } else {
    const height = title.length > 10 ? .252 : .328;
    line(title, -height * .5, height);
  }
  const data = new VertexData();
  data.positions = positions;
  data.colors = colors;
  data.indices = indices;
  return data;
}
