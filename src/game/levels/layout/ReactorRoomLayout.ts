import { Vector3 } from '@babylonjs/core';

/** Sectors around the room, starting at the corridor (+Z). Stations face inward. */
export class ReactorRoomLayout {
  constructor(readonly center: Vector3, readonly radius: number, readonly height: number) {}

  at(sector: number, inset = 0, y = 0, across = 0): Vector3 {
    const yaw = sector * Math.PI / 4, distance = this.radius - inset;
    return new Vector3(this.center.x + Math.sin(yaw) * distance + Math.cos(yaw) * across, y,
      this.center.z + Math.cos(yaw) * distance - Math.sin(yaw) * across);
  }

  station(sector: number) {
    return { position: this.at(sector, 1.05), yaw: sector * Math.PI / 4 + Math.PI };
  }

  get ammo() { return this.station(1); }
  get shop() { return this.station(3); }
  get airlock() { return { position: this.at(7), yaw: -Math.PI / 4 }; }
}
