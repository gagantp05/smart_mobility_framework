import math
import heapq
import random

# Coordinates for 7 Bengaluru Nodes
NODES = {
    "Silk Board":      {"lat": 12.9172, "lng": 77.6228},
    "Hebbal":          {"lat": 13.0358, "lng": 77.5970},
    "MG Road":         {"lat": 12.9756, "lng": 77.6097},
    "Electronic City": {"lat": 12.8399, "lng": 77.6770},
    "Whitefield":      {"lat": 12.9698, "lng": 77.7499},
    "KR Puram":        {"lat": 13.0050, "lng": 77.6960},
    "Airport Road":    {"lat": 13.1989, "lng": 77.7068},
}

# Graph Edges (Undirected)
# distance in km, base_speed in km/h, pollution_score (0-100, lower is better)
# We will define a connected graph.
EDGES = [
    ("Electronic City", "Silk Board", {"distance": 10.5, "base_speed": 60, "pollution": 30}),
    ("Silk Board", "MG Road", {"distance": 8.2, "base_speed": 30, "pollution": 80}),
    ("Silk Board", "KR Puram", {"distance": 14.0, "base_speed": 40, "pollution": 60}),
    ("MG Road", "Hebbal", {"distance": 9.5, "base_speed": 35, "pollution": 70}),
    ("MG Road", "KR Puram", {"distance": 12.0, "base_speed": 45, "pollution": 60}),
    ("Whitefield", "KR Puram", {"distance": 8.5, "base_speed": 40, "pollution": 50}),
    ("Whitefield", "Silk Board", {"distance": 16.0, "base_speed": 50, "pollution": 40}),
    ("Hebbal", "KR Puram", {"distance": 15.0, "base_speed": 55, "pollution": 55}),
    ("Hebbal", "Airport Road", {"distance": 22.0, "base_speed": 80, "pollution": 20}),
    ("KR Puram", "Airport Road", {"distance": 25.0, "base_speed": 70, "pollution": 25}),
]

def haversine(lat1, lng1, lat2, lng2):
    R = 6371
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return R * 2 * math.asin(math.sqrt(a))

def get_current_graph():
    """Builds the graph with dynamic congestion values injected."""
    graph = {node: {} for node in NODES}
    for u, v, data in EDGES:
        # Simulate live congestion affecting speed (random for demo)
        # 1.0 means no congestion, 0.2 means heavily congested
        congestion_factor = random.uniform(0.3, 1.0)
        
        # Traffic levels for UI
        if congestion_factor > 0.8:
            level = "low"
        elif congestion_factor > 0.5:
            level = "moderate"
        else:
            level = "heavy"
            
        real_speed = max(10, data["base_speed"] * congestion_factor)
        time_minutes = (data["distance"] / real_speed) * 60
        
        edge_info = {
            "distance": data["distance"],
            "speed": round(real_speed, 1),
            "time": time_minutes,
            "pollution": data["pollution"],
            "congestion": level,
            "congestion_factor": congestion_factor
        }
        graph[u][v] = edge_info
        graph[v][u] = edge_info
    return graph

def _reconstruct_path(came_from, current, graph):
    path_nodes = [current]
    while current in came_from:
        current = came_from[current]
        path_nodes.insert(0, current)
        
    # Build detailed route info
    distance = 0.0
    time = 0.0
    pollution_total = 0.0
    segments = []
    
    for i in range(len(path_nodes)-1):
        u = path_nodes[i]
        v = path_nodes[i+1]
        edge = graph[u][v]
        distance += edge["distance"]
        time += edge["time"]
        pollution_total += edge["pollution"] * edge["distance"] # weighted by distance
        
        segments.append({
            "from": u,
            "to": v,
            "from_coord": [NODES[u]["lat"], NODES[u]["lng"]],
            "to_coord": [NODES[v]["lat"], NODES[v]["lng"]],
            "distance": edge["distance"],
            "time": edge["time"],
            "speed": edge["speed"],
            "congestion": edge["congestion"]
        })
        
    return {
        "nodes": path_nodes,
        "segments": segments,
        "total_distance_km": round(distance, 1),
        "total_time_min": round(time, 1),
        "avg_pollution": round(pollution_total / distance) if distance > 0 else 0
    }

def find_shortest_path_dijkstra(start, goal, graph, weight_key="distance"):
    """
    Standard Dijkstra based on a specific weight (e.g. distance or pollution)
    """
    queue = [(0, start)]
    came_from = {}
    cost_so_far = {start: 0}
    
    while queue:
        current_cost, current = heapq.heappop(queue)
        
        if current == goal:
            break
            
        for next_node, edge_data in graph[current].items():
            new_cost = cost_so_far[current] + edge_data[weight_key]
            if next_node not in cost_so_far or new_cost < cost_so_far[next_node]:
                cost_so_far[next_node] = new_cost
                priority = new_cost
                heapq.heappush(queue, (priority, next_node))
                came_from[next_node] = current
                
    if goal not in came_from and start != goal:
        return None # No path
        
    return _reconstruct_path(came_from, goal, graph)

def find_fastest_path_astar(start, goal, graph):
    """
    A* algorithm optimizing for TIME.
    Heuristic: straight line distance / max possible speed.
    """
    MAX_SPEED = 100.0 # km/h
    
    def heuristic(node_a, node_b):
        dist = haversine(NODES[node_a]["lat"], NODES[node_a]["lng"],
                         NODES[node_b]["lat"], NODES[node_b]["lng"])
        return (dist / MAX_SPEED) * 60 # time in minutes
        
    queue = [(0, start)]
    came_from = {}
    cost_so_far = {start: 0}
    
    while queue:
        _, current = heapq.heappop(queue)
        
        if current == goal:
            break
            
        for next_node, edge_data in graph[current].items():
            new_cost = cost_so_far[current] + edge_data["time"]
            if next_node not in cost_so_far or new_cost < cost_so_far[next_node]:
                cost_so_far[next_node] = new_cost
                priority = new_cost + heuristic(next_node, goal)
                heapq.heappush(queue, (priority, next_node))
                came_from[next_node] = current
                
    if goal not in came_from and start != goal:
        return None
        
    return _reconstruct_path(came_from, goal, graph)
