import type { Vector3 } from '@babylonjs/core';

/** Horizontal bounds also cover shortcuts between waypoints at different heights. */
export class NavigationArea {
  constructor(public minX = Infinity, public maxX = -Infinity,
    public minZ = Infinity, public maxZ = -Infinity) {}

  include(point: Vector3): void {
    if (point.x < this.minX) this.minX = point.x;
    if (point.x > this.maxX) this.maxX = point.x;
    if (point.z < this.minZ) this.minZ = point.z;
    if (point.z > this.maxZ) this.maxZ = point.z;
  }

  overlaps(other: NavigationArea): boolean {
    return this.minX <= other.maxX && this.maxX >= other.minX &&
      this.minZ <= other.maxZ && this.maxZ >= other.minZ;
  }

  static segment(a: Vector3, b: Vector3): NavigationArea {
    const area = new NavigationArea();
    area.include(a);
    area.include(b);
    return area;
  }
}

export class NavigationChanges {
  private readonly recent: NavigationArea[] = [];
  private readonly lastEditByTile = new Map<string,number>();
  private static readonly tileSize = 4;
  private static readonly historyLimit = 64;
  revision = 0;

  record(min: Vector3, max: Vector3, padding: number): void {
    const area = NavigationArea.segment(min, max);
    area.minX -= padding;
    area.minZ -= padding;
    area.maxX += padding;
    area.maxZ += padding;
    this.recent.push(area);
    if (this.recent.length > NavigationChanges.historyLimit) this.recent.shift();
    ++this.revision;
    this.visitTiles(area,key=>{ this.lastEditByTile.set(key,this.revision); return false; });
  }

  unchanged(since: number, area?: NavigationArea): boolean {
    const distance = this.revision - since;
    if (distance === 0) return true;
    if (!area || distance < 0) return false;
    if (distance > this.recent.length)
      return !this.visitTiles(area,key=>(this.lastEditByTile.get(key) ?? 0)>since);
    for (let i = this.recent.length - distance; i < this.recent.length; ++i) {
      if (area.overlaps(this.recent[i])) return false;
    }
    return true;
  }

  private visitTiles(area:NavigationArea, visit:(key:string)=>boolean):boolean {
    const size=NavigationChanges.tileSize;
    for (let x=Math.floor(area.minX/size);x<=Math.floor(area.maxX/size);++x)
      for (let z=Math.floor(area.minZ/size);z<=Math.floor(area.maxZ/size);++z)
        if (visit(x+':'+z)) return true;
    return false;
  }
}
