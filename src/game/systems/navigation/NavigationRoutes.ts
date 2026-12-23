import { navigationConfig } from './config';
import { Vector3 } from '@babylonjs/core';
import type { Graph, Link, NodeId } from 'ngraph.graph';
import { nba, type PathFinder } from 'ngraph.path';
import { NavigationArea, type NavigationChanges } from './NavigationChanges';

interface EdgeClearance {
  blocked?: boolean;
  blockedIgnoringDoors?: boolean;
}

export interface NavigationEdge extends EdgeClearance {
  length: number;
  flights?: EdgeClearance[];
}

/** A convex portion of the walkable map, shared by agents navigating the same room or tunnel. */
export interface NavigationScope {
  readonly id:string;
  readonly tunnel?: boolean;
  contains(point: Vector3):boolean;
}

interface GraphRoute {
  points: readonly Vector3[];
  area: NavigationArea;
  revision: number;
}

export class NavigationRoutes {
  private readonly routeCache = new Map<string, GraphRoute>();
  private static readonly routeCacheLimit = 256;
  private readonly walk: PathFinder<Vector3>;
  private readonly breach: PathFinder<Vector3>;
  private searchArea = new NavigationArea();
  private scope?: NavigationScope;

  constructor(private readonly graph: Graph<Vector3, NavigationEdge>, private readonly changes: NavigationChanges,
    private readonly segmentPassable: (from: Vector3, to: Vector3, allowBreakable: boolean) => boolean,
    private readonly flightIndex?: number) {
    this.walk = this.createFinder(false);
    this.breach = this.createFinder(true);
  }

  connect(from: NodeId, to: NodeId): void {
    const length = Vector3.Distance(this.graph.getNode(from)!.data, this.graph.getNode(to)!.data);
    this.graph.addLink(from, to, { length });
  }

  clearPaths(): void { this.routeCache.clear(); }

  findGraphPath(start: string, end: string, allowBreakable: boolean, scope?:NavigationScope): GraphRoute {
    const revision = this.changes.revision;
    const key = (scope?.id ?? '') + (allowBreakable ? '|breakable:' : '|strict:') + start + '|' + end;
    const cached = this.routeCache.get(key);
    if (cached && this.changes.unchanged(cached.revision, cached.area)) {
      cached.revision = revision;
      return cached;
    }

    const origin = this.graph.getNode(start)!;
    this.scope = scope;
    this.searchArea = NavigationArea.segment(origin.data, this.graph.getNode(end)!.data);
    const finder = allowBreakable ? this.breach : this.walk;
    const result = start === end ? [origin] : finder.find(start, end);
    const points = result[0]?.id === end && result[result.length - 1]?.id === start
      ? result.map(node => node.data).reverse() : [];
    const route = { points, area: this.searchArea, revision };
    if (!cached && this.routeCache.size >= NavigationRoutes.routeCacheLimit)
      this.routeCache.delete(this.routeCache.keys().next().value!);
    this.routeCache.set(key, route);
    return route;
  }

  private createFinder(allowBreakable: boolean): PathFinder<Vector3> {
    return nba(this.graph, {
      distance: (a, b, link) => link.data.length + (allowBreakable && this.isBlocked(a.data, b.data, link, false) ? navigationConfig.breachPathPenalty : 0),
      heuristic: (a, b) => Vector3.Distance(a.data, b.data),
      blocked: (a, b, link) => {
        if (this.scope && !this.scope.contains(b.data)) return true;
        // Include rejected edges as well: opening one can make a failed search succeed.
        this.searchArea.include(a.data);
        this.searchArea.include(b.data);
        return this.isBlocked(a.data, b.data, link, allowBreakable);
      }
    });
  }

  private isBlocked(from: Vector3, to: Vector3, link: Link<NavigationEdge>, allowBreakable: boolean): boolean {
    const edge = this.flightIndex===undefined ? link.data :
      ((link.data.flights ??= [])[this.flightIndex] ??= {});
    if (allowBreakable) return edge.blockedIgnoringDoors ??= !this.segmentPassable(from, to, true);
    return edge.blocked ??= !this.segmentPassable(from, to, false);
  }

  closestReachablePath(start: string, target: Vector3, allowBreakable: boolean, scope?:NavigationScope): Vector3[] {
    const queue: NodeId[] = [start];
    const parent = new Map<NodeId, NodeId | undefined>([[start, undefined]]);
    let best: NodeId = start;
    let bestDistance = Vector3.DistanceSquared(this.graph.getNode(start)!.data, target);

    for (let index = 0; index < queue.length; ++index) {
      const current = queue[index];
      const currentNode = this.graph.getNode(current)!;
      const distance = Vector3.DistanceSquared(currentNode.data, target);
      if (distance < bestDistance) {
        best = current;
        bestDistance = distance;
      }
      this.graph.forEachLinkedNode(current, (next, link) => {
        if (parent.has(next.id) || (scope && !scope.contains(next.data)) ||
          this.isBlocked(currentNode.data, next.data, link, allowBreakable)) return;
        parent.set(next.id, current);
        queue.push(next.id);
      });
    }

    const ids: NodeId[] = [];
    for (let id: NodeId | undefined = best; id !== undefined; id = parent.get(id)) ids.push(id);
    ids.reverse();
    return ids.map(id => this.graph.getNode(id)!.data);
  }
}
