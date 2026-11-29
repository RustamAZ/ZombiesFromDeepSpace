export interface AmmoCrateConfig {
  readonly price:number;
  readonly ammo:number;
  readonly size:number;
  readonly pickupRange:number;
  readonly feedRadius:number;
  readonly depotInteractionRange:number;
}

export const ammoCrateConfig:AmmoCrateConfig={
  price:3,
  ammo:30,
  size:0.62,
  pickupRange:2.6,
  feedRadius:2.15,
  depotInteractionRange:3
};
