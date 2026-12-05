import { Vector3 } from '@babylonjs/core';
import type { Graph, Link, NodeId } from 'ngraph.graph';
import { nba } from 'ngraph.path';

export class NavigationRoutes {
  private readonly edgeCache = new Map<string, boolean>();
  private readonly routeCache = new Map<string, Vector3[]>();
  private static readonly routeCacheLimit = 256;

  constructor(private readonly graph: Graph<Vector3, boolean>,
    private readonly segmentPassable: (from: Vector3, to: Vector3, allowBreakable: boolean) => boolean) { }

  clearPaths(): void { this.routeCache.clear(); }

  invalidateEdge(id: Link<boolean>['id']): void {
    this.edgeCache.delete('strict:' + String(id));
    this.edgeCache.delete('breakable:' + String(id));
  }

  findGraphPath(start: string, end: string, allowBreakable: boolean): Vector3[] {
    if (start === end) return [this.graph.getNode(start)!.data];
    const cacheKey = (allowBreakable ? 'breakable:' : 'strict:') + start + '|' + end;
    const cached = this.routeCache.get(cacheKey);
    if (cached) return cached.slice();
    const finder = nba(this.graph, {
      distance: (a, b, link) => Vector3.Distance(a.data, b.data) +
        (allowBreakable && this.isBlocked(a.data, b.data, link, false) ? 4 : 0),
      heuristic: (a, b) => Vector3.Distance(a.data, b.data),
      blocked: (a, b, link) => this.isBlocked(a.data, b.data, link, allowBreakable)
    });
    const result = finder.find(start, end);
    const route = result[0]?.id === end && result[result.length - 1]?.id === start
      ? result.slice().reverse().map(node => node.data) : [];
    if (this.routeCache.size >= NavigationRoutes.routeCacheLimit)
      this.routeCache.delete(this.routeCache.keys().next().value!);
    this.routeCache.set(cacheKey, route);
    return route.slice();
  }

  private isBlocked(from: Vector3, to: Vector3, link: Link<boolean>, allowBreakable: boolean): boolean {
    const id = (allowBreakable ? 'breakable:' : 'strict:') + String(link.id);
    if (!this.edgeCache.has(id)) this.edgeCache.set(id, !this.segmentPassable(from, to, allowBreakable));
    return this.edgeCache.get(id)!;
  }

  closestReachablePath(start: string, target: Vector3, allowBreakable: boolean): Vector3[] {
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
        if (parent.has(next.id) || this.isBlocked(currentNode.data, next.data, link, allowBreakable)) return;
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
