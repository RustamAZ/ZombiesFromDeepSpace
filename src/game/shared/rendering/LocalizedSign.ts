import { Color3, Mesh, StandardMaterial, type TransformNode } from '@babylonjs/core';
import { signTexts, type SignId } from '../../data/localization/signTexts';
import { languageSettings } from '../../data/settings/LanguageSettings';
import { bubbleLetters } from './BubbleLetters';

export function mountLocalizedSign(anchor: TransformNode, id: SignId): Mesh {
  const scene = anchor.getScene();
  const face = new Mesh(id + '-header-text', scene);
  face.parent = anchor;
  face.isPickable = false;

  const material = new StandardMaterial(id + '-header-ink', scene);
  material.backFaceCulling = false;
  material.disableLighting = true;
  material.emissiveColor = Color3.White();
  face.material = material;

  // Imported GLB anchors have a mirrored Z axis. The cargo sign is native to Babylon.
  const outward = id === 'cargo' ? -1 : 1;
  const unsubscribe = languageSettings.subscribe(language => {
    const { title, subtitle } = signTexts[language][id];
    // Applying new geometry recreates the bounds in local space.
    face.unfreezeWorldMatrix();
    bubbleLetters(title, subtitle, outward).applyToMesh(face);
    face.freezeWorldMatrix();
  });
  face.onDisposeObservable.addOnce(() => {
    unsubscribe();
    material.dispose();
  });
  return face;
}
