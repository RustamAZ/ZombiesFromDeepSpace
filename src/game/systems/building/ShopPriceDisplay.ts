import { AbstractMesh, Color3, DynamicTexture, Material, Scene, StandardMaterial } from '@babylonjs/core';

export class ShopPriceDisplay {
  private readonly texture: DynamicTexture;
  private lastPrice?: number;
  private wasAffordable?: boolean;

  constructor(scene: Scene, face: AbstractMesh, price: number, availableCoins: number,
    private readonly importedUV = false) {
    face.isPickable = false;

    this.texture = new DynamicTexture('shop-price', { width: 320, height: 128 }, scene, false);
    this.texture.hasAlpha = true;
    const material = new StandardMaterial('shop-price-glass', scene);
    material.disableLighting = true;
    material.diffuseTexture = this.texture;
    material.emissiveColor = Color3.White();
    material.specularColor = Color3.Black();
    material.useAlphaFromDiffuseTexture = true;
    material.transparencyMode = Material.MATERIAL_ALPHATEST;
    face.material = material;
    this.update(price, availableCoins);
    face.onDisposeObservable.addOnce(() => {
      material.dispose();
      this.texture.dispose();
    });
  }

  update(price: number, availableCoins: number): void {
    const affordable = availableCoins >= price;
    if (price === this.lastPrice && affordable === this.wasAffordable) return;
    this.lastPrice = price;
    this.wasAffordable = affordable;

    const ctx = this.texture.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 320, 128);
    const frame = (inset: number, cut: number, color: string) => {
      const right = 320 - inset, bottom = 128 - inset;
      ctx.beginPath();
      ctx.moveTo(inset + cut, inset);
      ctx.lineTo(right - cut, inset);
      ctx.lineTo(right, inset + cut);
      ctx.lineTo(right, bottom - cut);
      ctx.lineTo(right - cut, bottom);
      ctx.lineTo(inset + cut, bottom);
      ctx.lineTo(inset, bottom - cut);
      ctx.lineTo(inset, inset + cut);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    if (this.importedUV) {
      ctx.fillStyle = '#123544';
      ctx.fillRect(0, 0, 320, 128);
    } else {
      frame(0, 21, '#495467');
      frame(4, 18, '#EEDDCF');
      frame(11, 14, '#286572');
      frame(15, 11, '#123544');
    }

    ctx.fillStyle = '#FFF1D9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText(String(price), 132, 67, 170);
    ctx.fillStyle = '#071E28';
    ctx.beginPath();
    ctx.arc(246, 64, 22, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = affordable ? '#65ED9A' : '#FF626B';
    ctx.beginPath();
    ctx.arc(246, 64, 16, 0, 2 * Math.PI);
    ctx.fill();
    this.texture.update(!this.importedUV);
  }
}
