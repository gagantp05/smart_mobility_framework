// graph.ts — Road graph data structures for the routing engine

export interface Node {
  id:   string;
  lat:  number;
  lon:  number;
  name: string;
}

export interface Edge {
  from:         string;   // Node id
  to:           string;   // Node id
  baseWeight:   number;   // km or travel time in minutes
  currentWeight?: number; // Adjusted weight after applying penalties
}

export interface RoadGraph {
  nodes: Map<string, Node>;
  edges: Map<string, Edge[]>;   // adjacency list: nodeId → outgoing edges
}

export function buildGraph(nodes: Node[], edges: Edge[]): RoadGraph {
  const nodeMap = new Map<string, Node>();
  const edgeMap = new Map<string, Edge[]>();

  for (const n of nodes) {
    nodeMap.set(n.id, n);
    edgeMap.set(n.id, []);
  }

  for (const e of edges) {
    edgeMap.get(e.from)?.push({ ...e, currentWeight: e.baseWeight });
    // For undirected roads, add reverse edge too:
    edgeMap.get(e.to)?.push({
      from: e.to, to: e.from,
      baseWeight: e.baseWeight,
      currentWeight: e.baseWeight,
    });
  }

  return { nodes: nodeMap, edges: edgeMap };
}