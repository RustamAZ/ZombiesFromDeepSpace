import { DynamicTexture, Texture, type Scene } from '@babylonjs/core';

/** Grayscale panel finish, tinted by the wall or ceiling paint and lit by the room lights. */
export function createHullPlateTexture(scene: Scene): DynamicTexture {
  const texture = new DynamicTexture('reactor-hull-plates', 512, scene, true);
  const ctx = texture.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#788185';
  ctx.fillRect(0, 0, 512, 512);
  const plate = (x: number, y: number, w: number, h: number, top: string, bottom: string) => {
    const enamel = ctx.createLinearGradient(0, y, 0, y + h);
    enamel.addColorStop(0, top); enamel.addColorStop(1, bottom);
    ctx.fillStyle = enamel; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = '#f6f8f7'; ctx.fillRect(x + 4, y + 3, w - 8, 2);
    ctx.fillStyle = '#a6afb0'; ctx.fillRect(x + 3, y + h - 6, w - 6, 3);
    ctx.fillStyle = '#9da8aa';
    for (const dx of [12, w - 12]) for (const dy of [12, h - 12]) ctx.fillRect(x + dx, y + dy, 3, 3);
  };
  plate(0, 0, 512, 274, '#eaf1f0', '#cedad9');
  plate(0, 274, 204, 238, '#d5dedd', '#cad4d4');
  plate(204, 274, 308, 238, '#edf0ef', '#dbe1df');
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.update();
  return texture;
}
