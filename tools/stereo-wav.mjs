export function wav(channels, rate) {
  const bytes = Buffer.alloc(44 + channels[0].length * 4);
  bytes.write('RIFF');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  channels.forEach((channel, ch) => channel.forEach((x, i) => {
    if (!Number.isFinite(x) || Math.abs(x) >= 1) throw Error('Bad sample at ' + i);
    bytes.writeInt16LE(Math.round(x * 32767), 44 + 4 * i + 2 * ch);
  }));
  return bytes;
}
