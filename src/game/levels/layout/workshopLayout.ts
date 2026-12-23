export interface ModuleDefinition {
  /** Zero-based slots equipped once when the module joins the playable ship. */
  startingTurretSlots?:readonly number[];
  inspectionWindow?:boolean;
  narrowWidth?:number;
  kind:string; model:string; width:number; length:number; exitHeight:number; turretLimit:number;
}

// Local +Z points away from the core, towards the docking collar.
export function moduleHalfWidth(module:ModuleDefinition,localZ:number) {
  const taper=module.width-(module.narrowWidth ?? module.width);
  return (module.width-taper*(.5+localZ/module.length))/2;
}

type Point = readonly [x: number, z: number];
export type Room = {
  readonly cell: Point;
  readonly accent: 'yellow' | 'coral' | 'mint';
  readonly halfSize?: number;
  readonly halfWidth?: number;
  readonly height?: number;
  readonly module?: ModuleDefinition;
  readonly centerOffset?: Point;
  readonly reactorCeiling?: number;
  readonly turretPads?: {
    readonly positions: readonly (readonly [number,number,number])[]; // World coordinates, metres.
    readonly yawRadians: number;
  };
};

export const halfRoom = 8;
export const cellSpacing = 21;
export const doorWidth = 4.2;
export const doorHeight = 3;

export const rooms = {
  spawn:   { cell: [0, 2], accent: 'coral' },
  defense: { cell: [0, 1], accent: 'yellow' },
  core:    { cell: [0, 0], accent: 'mint' }
} as const satisfies Record<string, Room>;

export type RoomId = keyof typeof rooms;
export const tunnels: readonly (readonly [RoomId, RoomId])[] = [
  ['spawn', 'defense'], ['defense', 'core']
];
