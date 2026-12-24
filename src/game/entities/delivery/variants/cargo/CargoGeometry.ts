import type { Scene } from '@babylonjs/core';
import { FacetedGeometry } from '../../../../shared/rendering/FacetedGeometry';
import { parcelConfig } from '../../config';

export type { Point } from '../../../../shared/rendering/FacetedGeometry';

export class CargoGeometry extends FacetedGeometry {
  override build(scene:Scene,unitMeters=parcelConfig.size/32){
    return super.build(scene,unitMeters,'parcel');
  }
}
