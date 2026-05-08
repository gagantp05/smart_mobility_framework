// dijkstra.ts — Classic Dijkstra with a binary min-heap (priority queue)

import { RoadGraph, Node } from "./graph";

export interface RouteResult {
  path:          Node[];          // Ordered list of nodes from start → end
  totalWeight:   number;          // Adjusted total cost (penalised travel time)
  baseWeight:    number;          // What the journey would cost without any incidents
  penaltyFactor: number;          // How much worse: totalWeight / baseWeight
  edges:         string[];        // "nodeA → nodeB" labels for display
}

// Minimal priority queue using a sorted array
// (Good enough for graphs <1000 nodes in a hackathon — swap for a heap in prod)
class MinPQ {
  private items: { id: string; priority: number }[] = [];

  enqueue(id: string, priority: number) {
    this.items.push({ id, priority });
    this.items.sort((a, b) => a.priority - b.priority);
  }

  dequeue() { return this.items.shift(); }
  isEmpty()  { return this.items.length === 0; }
}

export function dijkstra(
  graph:   RoadGraph,
  startId: string,
  endId:   string
): RouteResult | null {
  if (!graph.nodes.has(startId) || !graph.nodes.has(endId)) return null;

  const dist:  Map<string, number> = new Map();
  const prev:  Map<string, string | null> = new Map();
  const pq = new MinPQ();

  // Initialise all distances to infinity
  for (const id of graph.nodes.keys()) {
    dist.set(id, Infinity);
    prev.set(id, null);
  }

  dist.set(startId, 0);
  pq.enqueue(startId, 0);

  while (!pq.isEmpty()) {
    const current = pq.dequeue()!;

    if (current.id === endId) break;           // Found shortest path
    if (current.priority > dist.get(current.id)!) continue;  // Stale entry

    for (const edge of graph.edges.get(current.id) ?? []) {
      const weight  = edge.currentWeight ?? edge.baseWeight;
      const newDist = dist.get(current.id)! + weight;

      if (newDist < dist.get(edge.to)!) {
        dist.set(edge.to, newDist);
        prev.set(edge.to, current.id);
        pq.enqueue(edge.to, newDist);
      }
    }
  }

  // Reconstruct path
  const pathIds: string[] = [];
  let cursor: string | null = endId;

  while (cursor !== null) {
    pathIds.unshift(cursor);
    cursor = prev.get(cursor) ?? null;
  }

  if (pathIds[0] !== startId) return null;  // No path found

  const pathNodes = pathIds.map(id => graph.nodes.get(id)!);
  const totalWeight = dist.get(endId)!;

  // Compute base weight (no penalties)
  let baseWeight = 0;
  for (let i = 0; i < pathIds.length - 1; i++) {
    const edges = graph.edges.get(pathIds[i]) ?? [];
    const edge  = edges.find(e => e.to === pathIds[i + 1]);
    if (edge) baseWeight += edge.baseWeight;
  }

  return {
    path:          pathNodes,
    totalWeight,
    baseWeight,
    penaltyFactor: baseWeight > 0 ? totalWeight / baseWeight : 1,
    edges:         pathIds.slice(0, -1).map((id, i) =>
      `${graph.nodes.get(id)!.name} → ${graph.nodes.get(pathIds[i + 1])!.name}`
    ),
  };
}