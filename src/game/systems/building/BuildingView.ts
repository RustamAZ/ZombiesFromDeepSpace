import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { WorldInteractionPanel } from '../../ui/WorldInteractionPanel';
import { texts } from '../../ui/texts';
import type { InteractionActions } from '../interaction/InteractionActions';

export class BuildingView {
  private readonly preview: Mesh;
  private readonly paint: StandardMaterial;
  private readonly panel: WorldInteractionPanel;

  constructor(scene: Scene) {
    this.preview = MeshBuilder.CreateBox('placement-preview', { width: 1.5, height: 0.06, depth: 1.5 }, scene);
    this.paint = new StandardMaterial('placement-paint', scene);
    this.paint.alpha = 0.45;
    this.preview.material = this.paint;
    this.preview.isPickable = false;
    this.preview.setEnabled(false);
    this.panel = new WorldInteractionPanel(scene);
  }

  update(button: Vector3, player: Vector3, carrying: boolean, candidate: { position: Vector3; valid: boolean } | undefined,
    action: InteractionActions, coins: number, yawRadians=0): void {
    this.preview.setEnabled(carrying && !!candidate);
    if (candidate) {
      this.preview.position.copyFrom(candidate.position).y += 0.04;
      this.preview.rotation.y=yawRadians;
    }
    this.paint.diffuseColor = candidate?.valid ? Color3.Green() : Color3.Red();
    if (action.shopBlock) {
      this.panel.showFacingNotice(button, player, 0.34, 0.7, texts.shopBlock[action.shopBlock]);
    } else if (action.e === 'buy' || action.e === 'take') {
      this.panel.showFacing(action.ePosition!, player, action.e === 'take' ? 0.25 : 0.34, 0.7,
        [{ key: 'E', label: texts.interactE[action.e], cost: action.buyCost,
          affordable: action.buyCost === undefined || coins >= action.buyCost }]);
    } else {
      this.panel.showFacing(candidate?.position ?? button, player, 0.43, 0.4,
        candidate?.valid ? [{ key: 'Q', label: texts.interactQ.install }] : []);
    }
  }

  dispose(): void {
    this.panel.dispose();
    this.preview.dispose(false, true);
  }
}
