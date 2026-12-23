import { navigationConfig } from './config';
import { Vector3 } from '@babylonjs/core';
import createGraph from 'ngraph.graph';
import { NavigationRoutes, type NavigationEdge, type NavigationScope } from './NavigationRoutes';
import { NavigationArea, NavigationChanges } from './NavigationChanges';
import type { Breach } from './DoorCrossing';

export type NavigationDoor = { revision: number; blocksCrossing?(from: Vector3, to: Vector3): boolean };
export type NavigationCell = { min: Vector3; max: Vector3; door?: NavigationDoor; receiveHit?(amount:number):void };
type Bounds = NavigationCell;
type Footprint = { x:number; z:number; sin:number; cos:number; halfWidth:number; halfDepth:number };
type Solid = Bounds & { floor?: boolean; slope?: number; breakable?: boolean; footprint?:Footprint; octagonRadius?:number };
function footprintDistanceSquared(p:Vector3,s:Solid):number {
  let dx:number,dz:number;
  if(s.footprint) {
    const f=s.footprint,lx=p.x-f.x,lz=p.z-f.z;
    dx=Math.max(0,Math.abs(lx*f.cos-lz*f.sin)-f.halfWidth);
    dz=Math.max(0,Math.abs(lx*f.sin+lz*f.cos)-f.halfDepth);
  } else {
    dx=Math.max(s.min.x-p.x,0,p.x-s.max.x);
    dz=Math.max(s.min.z-p.z,0,p.z-s.max.z);
  }
  return dx*dx+dz*dz;
}
const key = (x: number, z: number) => x + ':' + z;

export type NavigationPath = {
  points: Vector3[];
  breakTarget?: NavigationCell;
  blockedBy?: NavigationCell;
  searchArea?: NavigationArea;
};

// One geometry index and one graph for all movement profiles on this map.
class NavigationGeometry {
  readonly columns = new Map<string, Set<Solid>>();
  readonly graph = createGraph<Vector3, NavigationEdge>();
  readonly nodes = new Map<string, string[]>();
  readonly changes = new NavigationChanges();
  readonly graphChanges = new NavigationChanges();
  readonly flightChanges = new NavigationChanges();
  readonly doorsWithGeometryEdits = new Set<Bounds>();
  readonly flightOpenings = new Set<Bounds>();
  readonly breaches = new Map<string, Set<Breach>>();
  readonly flights: NavigationGrid[] = [];
  // Geometry is updated immediately. Several hits may dirty the same graph column before the next search.
  readonly dirtyColumns = new Map<string, boolean>();
}

export class NavigationGrid {
  private readonly routes: NavigationRoutes;
  private get graph() { return this.geometry.graph; }
  get changes() { return this.geometry.changes; }
  get revision(): number { return this.changes.revision; }

  constructor(readonly radius: number, readonly height: number,
    private readonly geometry = new NavigationGeometry(), private readonly clearance = 0) {
    const flightIndex = clearance > 0 ? geometry.flights.length : undefined;
    this.routes = new NavigationRoutes(geometry.graph, clearance ? geometry.flightChanges : geometry.graphChanges,
      (from, to, canBreak) => this.segmentPassable(from, to, canBreak), flightIndex);
    if (clearance) geometry.flights.push(this);
  }

  /** Both bounds are metres above the local deck. Positions stay in floor coordinates. */
  forFlight(bottom: number, top: number): NavigationGrid {
    if (!(bottom > 0 && top > bottom)) throw new RangeError('Invalid flight envelope');
    return this.geometry.flights.find(grid => grid.clearance === bottom && grid.height === top)
      ?? new NavigationGrid(this.radius, top, this.geometry, bottom);
  }

  private clearPaths(): void {
    this.routes.clearPaths();
    for (const grid of this.geometry.flights) grid.routes.clearPaths();
  }

  add(s: Solid): void { this.index(s, true); }
  remove(s: Solid): void { this.index(s, false); }

  doorGeometryChanged(area: Bounds): void { this.geometry.doorsWithGeometryEdits.add(area); }

  // A hole at head height may open before the floor-level stack is empty.
  flightOpeningChanged(area: Bounds): void {
    if (this.geometry.flights.length) this.geometry.flightOpenings.add(area);
  }

  trackBreach(door: Breach, enabled: boolean): void {
    this.eachColumn(door.bounds, this.radius * 4, column => {
      let local = this.geometry.breaches.get(column);
      if (enabled) {
        if (!local) this.geometry.breaches.set(column, local = new Set());
        local.add(door);
      } else if (local?.delete(door) && !local.size) this.geometry.breaches.delete(column);
    });
  }

  breachAhead(position: Vector3, goal: Vector3, scope: NavigationScope): Breach | undefined {
    if (!this.geometry.breaches.size) return undefined;
    const local = this.geometry.breaches.get(key(Math.floor(position.x), Math.floor(position.z)));
    if (!local) return undefined;
    let nearest: Breach | undefined, best = Infinity;
    for (const door of local) {
      if (!scope.contains(door.center)) continue;
      const distance = door.signedDistance(position);
      if (distance * door.signedDistance(goal) < 0 && Math.abs(distance) < best) {
        best = Math.abs(distance);
        nearest = door;
      }
    }
    return nearest;
  }

  doorPassageChanged(door: NavigationDoor, area: Bounds): void {
    this.changes.record(area.min, area.max, this.radius + 2);
    door.revision = this.revision;
  }

  replace(old: Solid[], current: Solid[], area: Bounds): void {
    if (!old.length && !current.length) return;
    for (const cell of old) this.index(cell, false);
    for (const cell of current) this.index(cell, true);
    const changesStaticGeometry = old.some(cell => !cell.breakable || cell.floor) ||
      current.some(cell => !cell.breakable || cell.floor);
    const padding = this.radius + 2; // Includes links across both ends of a doorway.
    this.changes.record(area.min, area.max, padding);
    for (const cell of old) if (cell.door) cell.door.revision = this.revision;
    for (const cell of current) if (cell.door) cell.door.revision = this.revision;
    this.dirtyGraphArea(area, changesStaticGeometry);
  }

  private dirtyGraphArea(area: Bounds, changesStaticGeometry: boolean): void {
    const padding = this.radius + 2;
    this.geometry.graphChanges.record(area.min, area.max, padding);
    if (this.geometry.flights.length) this.geometry.flightChanges.record(area.min, area.max, padding);
    this.eachColumn(area, padding, key => {
      if (changesStaticGeometry || !this.geometry.dirtyColumns.has(key)) this.geometry.dirtyColumns.set(key, changesStaticGeometry);
    });
  }

  pathUnchanged(revision:number, area?:NavigationArea, blocker?:NavigationCell): boolean {
    if (this.clearance && blocker?.door && !this.containsCell(blocker)) return false;
    if (revision === this.revision) return true;
    if (blocker?.door) return blocker.door.revision <= revision;
    return this.changes.unchanged(revision, blocker ? NavigationArea.segment(blocker.min,blocker.max) : area);
  }

  private refreshChangedEdges(): void {
    for (const area of this.geometry.doorsWithGeometryEdits) {
      this.geometry.flightOpenings.delete(area);
      this.dirtyGraphArea(area, false);
    }
    this.geometry.doorsWithGeometryEdits.clear();
    if (this.clearance && this.geometry.flightOpenings.size) {
      const padding = this.radius + 2;
      for (const area of this.geometry.flightOpenings) {
        this.geometry.flightChanges.record(area.min, area.max, padding);
        this.eachColumn(area, padding, column => {
          for (const id of this.geometry.nodes.get(column) ?? [])
            this.graph.forEachLinkedNode(id, (_, link) => { link.data.flights = undefined; });
        });
      }
      this.geometry.flightOpenings.clear();
    }
    for (const [column, changesStaticGeometry] of this.geometry.dirtyColumns) {
      for (const id of this.geometry.nodes.get(column) ?? []) {
        this.graph.forEachLinkedNode(id, (_, link) => {
          link.data.blocked = undefined;
          link.data.flights = undefined;
          if (changesStaticGeometry) link.data.blockedIgnoringDoors = undefined;
        });
      }
    }
    this.geometry.dirtyColumns.clear();
  }

  private eachColumn(b: Bounds, pad: number, visit: (k: string) => void): void {
    for (let x = Math.floor(b.min.x - pad); x <= Math.floor(b.max.x + pad); ++x)
      for (let z = Math.floor(b.min.z - pad); z <= Math.floor(b.max.z + pad); ++z) visit(key(x,z));
  }

  private index(s: Solid, add: boolean): void {
    this.eachColumn(s, this.radius + 0.01, k => {
      let bucket = this.geometry.columns.get(k);
      if (!bucket && add) this.geometry.columns.set(k, bucket = new Set());
      if (add) bucket!.add(s); else bucket?.delete(s);
    });
  }

  private top(s: Solid, z: number): number { return s.max.y + (s.slope ?? 0) * (z - s.min.z); }
  private over(x: number, z: number, s: Solid, pad: number): boolean {
    if (s.footprint) {
      const f=s.footprint,dx=x-f.x,dz=z-f.z;
      return Math.abs(dx*f.cos-dz*f.sin)<=f.halfWidth+pad &&
        Math.abs(dx*f.sin+dz*f.cos)<=f.halfDepth+pad;
    }
    if (s.octagonRadius && Math.abs(x-(s.min.x+s.max.x)/2)+Math.abs(z-(s.min.z+s.max.z)/2)>
      (s.octagonRadius+pad)*Math.SQRT2) return false;
    return x >= s.min.x-pad && x <= s.max.x+pad && z >= s.min.z-pad && z <= s.max.z+pad;
  }

  groundHeight(x:number,z:number):number|undefined {
    const column=this.geometry.columns.get(key(Math.floor(x),Math.floor(z)));
    let height:number|undefined;
    if (column) for (const s of column)
      if (s.floor && this.over(x,z,s,.01)) height=Math.max(height ?? -Infinity,this.top(s,z));
    return height;
  }

  build(): void {
    this.clearPaths();
    this.graph.clear();
    this.geometry.nodes.clear();
    for (const [k, solids] of this.geometry.columns) {
      const [x,z] = k.split(':').map(Number);
      const ids: string[] = [];
      for (const s of solids) {
        if (!s.floor || !this.over(x,z,s,0.001)) continue;
        const y = this.top(s,z), id = k + ':' + y.toFixed(2);
        if (!ids.includes(id)) { ids.push(id); this.graph.addNode(id,new Vector3(x,y,z)); }
      }
      if (ids.length) this.geometry.nodes.set(k,ids);
    }
    this.graph.forEachNode(n => {
      for (const [dx,dz] of [[1,0],[0,1],[1,1],[-1,1]]) {
        for (const id of this.geometry.nodes.get(key(n.data.x+dx,n.data.z+dz)) ?? []) {
          if (Math.abs(this.graph.getNode(id)!.data.y-n.data.y) <= navigationConfig.maxStepMeters) this.routes.connect(n.id, id);
        }
      }
    });
  }

  passable(a: Vector3, b: Vector3, allowBreakable = false): boolean {
    return this.segmentPassable(a,b,allowBreakable);
  }

  /** Flood only the doorway and its two approaches. Read live collisions even before graph caches refresh. */
  hasDoorCrossing(center: Vector3, yaw: number, width: number, thickness: number): boolean {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const face = thickness / 2 + this.radius;
    const depth = face + Math.SQRT2;
    const halfWidth = width / 2 - this.radius;
    const along = (p: Vector3) => (p.x - center.x) * sin + (p.z - center.z) * cos;
    const inside = (p: Vector3) => Math.abs(p.y - center.y) < 0.14 && Math.abs(along(p)) <= depth &&
      Math.abs((p.x - center.x) * cos - (p.z - center.z) * sin) <= halfWidth;
    const queue: string[] = [];
    const visited = new Set<string>();
    const extent = Math.ceil(Math.hypot(depth, halfWidth));
    for (let x = Math.floor(center.x) - extent; x <= Math.ceil(center.x) + extent; ++x) {
      for (let z = Math.floor(center.z) - extent; z <= Math.ceil(center.z) + extent; ++z) {
        for (const id of this.geometry.nodes.get(key(x, z)) ?? []) {
          const p = this.graph.getNode(id)!.data;
          if (along(p) > -face || !inside(p) || !this.isPointPassable(p)) continue;
          visited.add(id);
          queue.push(id);
        }
      }
    }
    for (let i = 0; i < queue.length; ++i) {
      const from = this.graph.getNode(queue[i])!.data;
      if (along(from) >= face) return true;
      this.graph.forEachLinkedNode(queue[i], next => {
        const id = next.id as string;
        if (visited.has(id) || !inside(next.data) || !this.passable(from, next.data)) return;
        visited.add(id);
        queue.push(id);
      });
    }
    return false;
  }

  breakableAt(p:Vector3): NavigationCell | undefined {
    for (const cell of this.geometry.columns.get(key(Math.floor(p.x),Math.floor(p.z))) ?? []) {
      if (!cell.breakable || cell.max.y<=p.y+this.clearance || cell.min.y>=p.y+this.height) continue;
      if (footprintDistanceSquared(p,cell)<=this.radius*this.radius) return cell;
    }
    return undefined;
  }

  private containsCell(cell:NavigationCell):boolean {
    const x=Math.floor((cell.min.x+cell.max.x)*0.5), z=Math.floor((cell.min.z+cell.max.z)*0.5);
    return this.geometry.columns.get(key(x,z))?.has(cell)===true;
  }

  canStrikeCell(from:Vector3,cell:NavigationCell,reach:number):boolean {
    return cell.max.y>from.y+this.clearance && cell.min.y<from.y+this.height &&
      footprintDistanceSquared(from,cell)<=reach*reach && this.containsCell(cell);
  }

  breakableAhead(from:Vector3,toward:Vector3,distance:number): NavigationCell | undefined {
    const direction=toward.subtract(from); direction.y=0;
    if (direction.lengthSquared()<0.0001) return undefined;
    direction.normalize();
    for (let step=0;step<=distance;step+=0.12) {
      const sample=from.add(direction.scale(step));
      const blocker=this.blockerAt(sample,false);
      if (blocker?.breakable) return blocker;
      if (blocker) return undefined;
    }
    return undefined;
  }

  breakableWithinReach(from:Vector3,toward:Vector3,reach:number,door?:NavigationDoor): NavigationCell | undefined {
    const direction=toward.subtract(from); direction.y=0;
    if (direction.lengthSquared()<0.0001) return undefined;
    direction.normalize();
    const seen=new Set<Solid>();
    let nearest:NavigationCell|undefined;
    let best=Infinity;
    for (let x=Math.floor(from.x-reach);x<=Math.floor(from.x+reach);++x) {
      for (let z=Math.floor(from.z-reach);z<=Math.floor(from.z+reach);++z) {
        for (const cell of this.geometry.columns.get(key(x,z)) ?? []) {
          if (seen.has(cell)) continue;
          seen.add(cell);
          if (!cell.breakable || (door && cell.door!==door) || cell.max.y<=from.y+this.clearance || cell.min.y>=from.y+this.height) continue;
          const dist2=footprintDistanceSquared(from,cell);
          if (dist2>reach*reach) continue;
          const center=cell.min.add(cell.max).scaleInPlace(0.5);
          const forward=(center.x-from.x)*direction.x+(center.z-from.z)*direction.z;
          if (forward < -0.15) continue;
          const lateral=(center.x-from.x)*direction.z-(center.z-from.z)*direction.x;
          const score=dist2+0.15*lateral*lateral+0.06*(center.y-from.y-(this.height+this.clearance)*0.5)**2;
          if (score<best) { best=score; nearest=cell; }
        }
      }
    }
    return nearest;
  }

  doorAssaultSpots(from:Vector3,toward:Vector3,planned?:NavigationCell): {position:Vector3;cell:NavigationCell}[] {
    const forward=toward.subtract(from); forward.y=0;
    if (forward.lengthSquared()<0.01) return [];
    forward.normalize();
    const side=new Vector3(forward.z,0,-forward.x);
    const {breach}=navigationConfig;
    const laneSpacing=this.radius*2+breach.laneGapMeters;
    let anchor=planned;
    if (!anchor || Vector3.DistanceSquared(from,anchor.min.add(anchor.max).scaleInPlace(0.5))>breach.anchorRangeMeters**2) {
      anchor=undefined;
      for (const offset of [0,-laneSpacing,laneSpacing]) {
        const origin=from.add(side.scale(offset));
        anchor=this.breakableAhead(origin,origin.add(forward),breach.searchRangeMeters);
        if (anchor) break;
      }
    }
    if (!anchor) return [];
    const center=anchor.min.add(anchor.max).scaleInPlace(0.5);
    if (anchor.receiveHit) {
      // Approach the near face of a wide obstacle. Its length is not the striking distance.
      const wideX=anchor.max.x-anchor.min.x>=anchor.max.z-anchor.min.z;
      const axis=wideX?'x':'z', face=wideX?'z':'x';
      const edge=from[face]>center[face] ? anchor.max[face]+this.radius+breach.standOffMeters : anchor.min[face]-this.radius-breach.standOffMeters;
      const spots=[];
      for (const offset of [0,-laneSpacing,laneSpacing]) {
        const position=center.clone();
        position.y=from.y;
        position[axis]+=offset;
        position[face]=edge;
        if (position[axis]>=anchor.min[axis] && position[axis]<=anchor.max[axis] && this.passable(position,position))
          spots.push({position,cell:anchor});
      }
      return spots;
    }
    const cellSize=Math.max(anchor.max.x-anchor.min.x,anchor.max.z-anchor.min.z);
    const standOff=this.radius+cellSize/2+breach.standOffMeters;
    const spots: {position:Vector3;cell:NavigationCell}[]=[];
    for (const offset of [0,-laneSpacing,laneSpacing,-laneSpacing*2,laneSpacing*2]) {
      const lane=center.add(side.scale(offset));
      const position=lane.subtract(forward.scale(standOff)); position.y=from.y;
      if (!this.passable(position,position)) continue;
      const cell=this.breakableAhead(position,lane,standOff+breach.probeExtensionMeters);
      if (cell) spots.push({position,cell});
    }
    return spots;
  }

  // A usable gap in a voxel doorway may lie entirely between two metre-grid lanes.
  addDoorLanes(x: number, z: number, yaw: number, width: number, cellSize: number, y=0): void {
    this.clearPaths();
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    const lanes=Math.round(width/cellSize)*2;
    for (let i=1;i<lanes;++i) {
      const offset=(i/lanes-0.5)*width;
      if (Math.abs(offset)+this.radius>=width/2 || (yaw===0 && Number.isInteger(offset))) continue;
      const ends=[-1,1].map(side=>{
        const p=new Vector3(x+sin*side+cos*offset,y,z+cos*side-sin*offset);
        const id='door:'+p.x+':'+p.z;
        this.graph.addNode(id,p);
        for(let gx=Math.floor(p.x-0.5);gx<=Math.ceil(p.x+0.5);gx++) {
          for(let gz=Math.floor(p.z-0.5);gz<=Math.ceil(p.z+0.5);gz++) {
            if (((gx-x)*sin+(gz-z)*cos)*side<0.5 || (gx-p.x)**2+(gz-p.z)**2>2.25) continue;
            const k=key(gx,gz);
            for (const n of this.geometry.nodes.get(k) ?? []) {
              if (!n.startsWith('door:') && this.graph.getNode(n)!.data.y===y) this.routes.connect(n, id);
            }
          }
        }
        const k=key(Math.floor(p.x),Math.floor(p.z));
        const bucket=this.geometry.nodes.get(k);
        if (bucket) bucket.push(id); else this.geometry.nodes.set(k,[id]);
        return id;
      });
      this.routes.connect(ends[0], ends[1]);
    }
  }

  private segmentPassable(a: Vector3, b: Vector3, allowBreakable: boolean): boolean {
    const steps = Math.max(1, Math.ceil(Vector3.Distance(a,b)/0.12));
    const sample=Vector3.Zero();
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    for (let i=0; i<=steps; ++i) {
      const t=i/steps;
      sample.set(a.x+dx*t,a.y+dy*t,a.z+dz*t);
      if (!this.isPointPassable(sample,allowBreakable)) return false;
    }
    return true;
  }

  approachPoint(from: Vector3, target: Vector3): Vector3 {
    const distance=Vector3.Distance(from,target);
    if (distance<0.001) return target.clone();
    const steps=Math.max(1,Math.ceil(distance/0.1));
    let lastRatio=0;
    for (let step=1;step<=steps;++step) {
      const ratio=step/steps;
      if (this.isPointPassable(Vector3.Lerp(from,target,ratio))) {
        lastRatio=ratio;
        continue;
      }
      let low=lastRatio;
      let high=ratio;
      for (let iteration=0;iteration<8;++iteration) {
        const middle=(low+high)*0.5;
        if (this.isPointPassable(Vector3.Lerp(from,target,middle))) low=middle;
        else high=middle;
      }
      return Vector3.Lerp(from,target,low);
    }
    return target.clone();
  }

  private isPointPassable(p: Vector3, allowBreakable = false): boolean {
    return this.blockerAt(p,allowBreakable)===null;
  }

  // null = clear, undefined = no supporting floor, otherwise the actual blocking cell.
  private blockerAt(p: Vector3, allowBreakable: boolean): Solid | null | undefined {
    const solids=this.geometry.columns.get(key(Math.floor(p.x),Math.floor(p.z)));
    if (!solids) return undefined;
    let support=false;
    for (const s of solids) {
      if (s.floor && this.over(p.x,p.z,s,0.01) && Math.abs(this.top(s,p.z)-p.y)<0.14) {
        support=true;
        continue;
      }
      if (allowBreakable && s.breakable) continue;
      if (footprintDistanceSquared(p,s)>this.radius*this.radius) continue;
      const z=Math.min(s.max.z,Math.max(s.min.z,p.z));
      // On a ramp the leading edge of the actor overlaps the landing before its centre reaches it.
      if (s.floor && !s.slope && z!==p.z && this.meetsLanding(p,solids,z,s.max.y)) continue;
      const bottom=s.min.y+(s.slope ?? 0)*(z-s.min.z);
      const lower = this.clearance || (s.floor ? 0.14 : 0.025);
      if (this.top(s,z)>p.y+lower && bottom<p.y+this.height-0.01) return s;
    }
    return support ? null : undefined;
  }

  private meetsLanding(p:Vector3,solids:Set<Solid>,edge:number,height:number):boolean {
    for (const ramp of solids) {
      if (ramp.floor && ramp.slope && this.over(p.x,p.z,ramp,.01) && this.over(p.x,edge,ramp,.01) &&
          Math.abs(this.top(ramp,p.z)-p.y)<.14 && Math.abs(this.top(ramp,edge)-height)<.01) return true;
    }
    return false;
  }

  private nearest(p: Vector3, scope?:NavigationScope, approach=false) {
    let best: string | undefined, distance = Infinity;
    // A large obstacle can cover every node in the immediate 3x3 neighborhood
    // even though the agent still has a clear connection to the graph around it.
    const searchRadius=Math.max(4,Math.ceil(this.radius*2)+2);
    for (let x=Math.round(p.x)-searchRadius; x<=Math.round(p.x)+searchRadius; ++x)
      for (let z=Math.round(p.z)-searchRadius; z<=Math.round(p.z)+searchRadius; ++z)
        for (const id of this.geometry.nodes.get(key(x,z)) ?? []) {
          const pos = this.graph.getNode(id)!.data, d = Vector3.DistanceSquared(pos,p);
          if (d < distance && (!scope || scope.contains(pos)) && (this.passable(p,pos) ||
            (approach && Math.abs(pos.y-p.y)<0.3 && this.passable(pos,pos)))) { best=id; distance=d; }
        }
    return best;
  }

  path(from: Vector3, to: Vector3, canBreach=true, scope?:NavigationScope): NavigationPath {
    if (scope && !scope.contains(to)) return {points:[], searchArea:NavigationArea.segment(from,from)};
    if (this.passable(from,to)) return {points:[to.clone()], searchArea:NavigationArea.segment(from,to)};
    // A sealed doorway spans its tunnel. A newcomer with a clear approach can join the assault directly.
    if (canBreach && scope?.tunnel) {
      const approach = this.approachFirstDoor([from,to]);
      if (approach?.breakTarget?.door?.blocksCrossing?.(from,to)) return approach;
    }
    const start=this.nearest(from,scope);
    const end=this.nearest(to,scope) ?? this.nearest(to,scope,true);
    if (!start || !end) return {points:[], searchArea:NavigationArea.segment(from,to)};
    this.refreshChangedEdges();
    const walk=this.routes.findGraphPath(start,end,false,scope);
    if (walk.points.length && this.passable(walk.points[walk.points.length-1],to)) {
      const area = NavigationArea.segment(from,to);
      for (const point of walk.points) area.include(point);
      return {points:[...walk.points,to.clone()], searchArea:area};
    }
    if (canBreach) {
      const viaDoor = walk.points.length ? walk.points : this.routes.findGraphPath(start,end,true,scope).points;
      if (viaDoor.length) {
        const reachesGoal = this.segmentPassable(viaDoor[viaDoor.length-1],to,true);
        const plan = this.approachFirstDoor(reachesGoal ? [...viaDoor,to] : viaDoor);
        if (plan) return plan;
      }
    }
    const partial=walk.points.length ? [...walk.points] : this.routes.closestReachablePath(start,to,false,scope);
    if (partial.length) partial.push(this.approachPoint(partial[partial.length-1],to));
    const frontier = partial[partial.length-1] ?? from;
    const blockedBy = this.breakableAhead(frontier,to,this.radius+0.5);
    const area = NavigationArea.segment(from,frontier);
    for (const point of partial) area.include(point);
    return {points:partial, blockedBy, searchArea:area};
  }

  private approachFirstDoor(path: readonly Vector3[]): NavigationPath | undefined {
    for (let i=1;i<path.length;++i) {
      const a=path[i-1], b=path[i];
      const steps=Math.max(1,Math.ceil(Vector3.Distance(a,b)/0.12));
      for (let j=1;j<=steps;++j) {
        const sample=Vector3.Lerp(a,b,j/steps);
        const cell=this.blockerAt(sample,false);
        if (cell===null) continue;
        if (!cell?.breakable) return undefined;
        return {points:[...path.slice(0,i),Vector3.Lerp(a,b,(j-1)/steps)],breakTarget:cell};
      }
    }
    return undefined;
  }
}
