import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, type Mesh, type TransformNode } from '@babylonjs/core';
import { signTexts, type SignId } from '../../data/localization/signTexts';
import { languageSettings } from '../../data/settings/LanguageSettings';

export function mountLocalizedSign(anchor: TransformNode, id: SignId): Mesh {
  const scene = anchor.getScene();
  const name = id + '-header-text';
  const face = MeshBuilder.CreatePlane(name, { width: 2.32, height: 0.58 }, scene);
  face.parent = anchor;
  face.isPickable = false;
  face.freezeWorldMatrix();

  const width = 512, height = 128;
  const texture = new DynamicTexture(name, { width, height }, scene, true);
  texture.hasAlpha = true;
  const material = new StandardMaterial(id + '-header-ink', scene);
  material.backFaceCulling = false;
  material.disableLighting = true;
  material.emissiveColor = Color3.White();
  material.diffuseTexture = texture;
  material.useAlphaFromDiffuseTexture = true;
  face.material = material;

  const ctx = texture.getContext() as CanvasRenderingContext2D;
  if (id !== 'airlock') {
    ctx.shadowColor = 'rgba(255, 178, 71, 0.8)';
    ctx.shadowBlur = 5;
  }
  const unsubscribe = languageSettings.subscribe(language => {
    const { title, subtitle } = signTexts[language][id];
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = id === 'passage' ? '#ffbb48' : '#fff1df';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = subtitle ? 'bold 54px sans-serif' : 'bold 74px sans-serif';
    ctx.fillText(title, width / 2, subtitle ? 34 : height/2, width - 8);
    if (subtitle) {
      ctx.font = 'bold 38px sans-serif';
      ctx.fillText(subtitle, width / 2, 98, width - 8);
    }
    texture.update();
  });
  face.onDisposeObservable.addOnce(() => {
    unsubscribe();
    material.dispose();
    texture.dispose();
  });
  return face;
}
