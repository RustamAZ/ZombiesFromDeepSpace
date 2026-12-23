export interface AmmoCrateConfig {
  readonly price:number;
  readonly ammo:number;
  readonly width:number;
  readonly height:number;
  readonly depth:number;
  readonly buttonRadiusMeters:number;
  readonly pickupWidthFraction:number;
  readonly pickupRange:number;
  readonly feedRadius:number;
  readonly depotInteractionRange:number;
}

export const ammoCrateConfig:AmmoCrateConfig={
  price:3,
  ammo:30,
  width:0.908,
  height:0.800,
  depth:0.595,
  buttonRadiusMeters:.55,
  pickupWidthFraction:.58,
  pickupRange:2.6,
  feedRadius:2.15,
  depotInteractionRange:3
};

export const ammoCratePhysics = {
  mass: 1.1, friction: 0.56, restitution: 0.1, ejectionSpeed: 1.55
} as const;
