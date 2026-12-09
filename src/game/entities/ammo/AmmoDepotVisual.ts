import { type AssetContainer, type Scene, type Vector3 } from '@babylonjs/core';
import { ShopStationView } from '../../systems/building/ShopStationView';
import type { InteractionActions } from '../../systems/interaction/InteractionActions';
import { WorldInteractionPanel } from '../../ui/WorldInteractionPanel';
import { texts } from '../../ui/texts';

export class AmmoDepotVisual extends ShopStationView {
  private readonly panel: WorldInteractionPanel;

  constructor(scene: Scene, origin: Vector3, coins: number, price: number, model?: AssetContainer) {
    super(scene, origin, coins, price, model, 'ammo');
    this.panel = new WorldInteractionPanel(scene);
  }

  show(player: Vector3, action: InteractionActions, price: number, coins: number): void {
    this.priceDisplay.update(price, coins);
    const buying = action.e === 'buyAmmo';
    const taking = action.e === 'takeAmmo';
    this.panel.showFacing((buying || taking) && action.ePosition ? action.ePosition : this.button, player, 0.45, 0.55,
      buying ? [{key:'E', label:texts.interactE.buyAmmo, cost:price, affordable:coins>=price}] :
        taking ? [{key:'E', label:texts.interactE.takeAmmo}] : []);
  }

  override dispose(): void { super.dispose(); this.panel.dispose(); }
}
