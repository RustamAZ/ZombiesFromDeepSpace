export interface ModuleDefinition {
  kind:string; model:string; width:number; length:number; exitHeight:number; turretLimit:number;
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
