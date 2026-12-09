# Requirements Document

## Introduction

This document specifies the requirements for two new sidebar modules added to the Smart Mobility Framework: the **Live Map** module and the **Smart Journey Planner** module. Both modules extend the existing React + TypeScript + Vite frontend and the FastAPI backend with real-time traffic visualization, AI-assisted routing, and interactive journey planning capabilities tailored for Bengaluru's road network.

The Live Map module provides city administrators and users with a real-time, interactive map of Bengaluru traffic conditions, incident overlays, heatmaps, and animated vehicle movement. The Smart Journey Planner module enables users to plan routes between any two points in Bengaluru with AI-powered route recommendations, ETA/fuel/CO2 estimates, and live congestion-aware rerouting.

---

## Glossary

- **Live_Map**: The frontend React page component rendered at `/map` that hosts the interactive Leaflet/Mapbox map and its controls.
- **Journey_Planner**: The frontend React page component rendered at `/journey` that hosts the route planning UI.
- **Map_Service**: The backend FastAPI router (`/api/v1/map`) that serves live traffic markers, incident overlays, heatmap data, and WebSocket updates.
- **Route_Service**: The backend FastAPI router (`/api/v1/routes`) that computes and returns route suggestions, ETA, fuel, and CO2 estimates.
- **Prediction_Service**: The backend module that generates AI-based congestion forecasts for the next 60 minutes.
- **WebSocket_Server**: The Socket.io or FastAPI WebSocket endpoint that pushes live map updates to connected clients.
- **Traffic_Marker**: A map overlay element representing a road segment or intersection with a color-coded congestion level.
- **Incident_Marker**: A map overlay element representing a reported incident (Accident, Signal Failure, Road Work).
- **Heatmap_Overlay**: A semi-transparent density layer rendered on the map to visualize aggregate congestion intensity.
- **Route_Suggestion**: A computed path between source and destination with associated metadata (distance, ETA, fuel, CO2, risk).
- **Congestion_Level**: A categorical classification of traffic density: `low` (Green), `moderate` (Yellow), or `heavy` (Red).
- **Mock_Location**: One of the predefined Bengaluru reference points: Silk Board, Hebbal, MG Road, Electronic City, Whitefield, KR Puram.
- **ETA**: Estimated Time of Arrival, expressed in minutes.
- **CO2_Estimate**: Estimated carbon dioxide emission for a route, expressed in grams.
- **Fuel_Estimate**: Estimated fuel consumption for a route, expressed in litres.
- **Filter_Panel**: The UI control panel on the Live Map that allows toggling visibility of congestion markers, incident markers, and speed overlays.
- **Mini_Analytics_Panel**: The collapsible side panel adjacent to the Live Map displaying summary statistics for the currently visible map area.
- **Voice_Search**: A UI affordance that captures microphone input and converts it to a location search query.
- **Rerouting_Alert**: A notification displayed to the user when the Route_Service detects that congestion on the active route has increased beyond a threshold.
- **Favorite_Route**: A user-saved Route_Suggestion stored in the browser's local storage or backend user profile.
- **Recent_Journey**: A Route_Suggestion automatically persisted after a journey is planned, accessible from the Journey_Planner history panel.

---

## Requirements

### Requirement 1: Live Map Page and Sidebar Integration

**User Story:** As a city administrator, I want a dedicated Live Map page accessible from the sidebar, so that I can monitor Bengaluru traffic conditions on an interactive map without leaving the dashboard.

#### Acceptance Criteria

1. THE Live_Map SHALL render a full-screen-capable interactive map using Leaflet with OpenStreetMap tiles as the default tile layer.
2. THE Sidebar SHALL include a "Live Map" navigation entry with a map icon that routes to `/map`; THE router SHALL register `/map` as a valid route rendering the Live_Map component.
3. THE Live_Map SHALL apply a dark-themed map style using Tailwind classes `bg-dark-800` for the page background and a CartoDB Dark Matter tile layer URL for the map tiles, consistent with the existing dashboard theme.
4. WHEN the Live_Map page mounts, THE Live_Map SHALL center the map on Bengaluru (latitude 12.9716, longitude 77.5946) at zoom level 12.
5. THE Live_Map SHALL render a fullscreen toggle button with `aria-label="Toggle fullscreen"`; WHEN the fullscreen button is clicked, THE Live_Map SHALL expand the map container to occupy the full browser viewport using the Fullscreen API.
6. WHEN the user exits fullscreen mode (via the toggle button or the Escape key), THE Live_Map SHALL restore the map container to its pre-fullscreen height and width.
7. IF the Leaflet map fails to initialize (e.g., the tile layer returns an error), THEN THE Live_Map SHALL display an inline error message "Map failed to load. Please refresh the page." in place of the map container.

---

### Requirement 2: Real-Time Traffic Density Markers

**User Story:** As a city administrator, I want color-coded traffic density markers on the map, so that I can instantly identify congested areas across Bengaluru.

#### Acceptance Criteria

1. THE Map_Service SHALL expose a `GET /api/v1/map/traffic-markers` endpoint that returns a JSON array of Traffic_Marker objects, each containing: `id`, `location_name`, `latitude`, `longitude`, `congestion_level`, `vehicle_count`, `speed_kmh`, `congestion_percent`, and `timestamp`.
2. THE Live_Map SHALL render each Traffic_Marker as a circle marker on the map with color determined by `congestion_level`: green (`#22c55e`) for `low`, yellow (`#eab308`) for `moderate`, and red (`#ef4444`) for `heavy`.
3. THE Live_Map SHALL display Traffic_Markers for all six Mock_Locations: Silk Board, Hebbal, MG Road, Electronic City, Whitefield, and KR Puram.
4. WHEN a user clicks a Traffic_Marker, THE Live_Map SHALL display a popup containing: location name, current speed (km/h), congestion percentage, vehicle count, and last updated timestamp formatted as ISO 8601 local time.
5. WHILE the Live_Map page is mounted and the browser tab is in the foreground, THE Live_Map SHALL poll `GET /api/v1/map/traffic-markers` every 5 seconds.
6. WHILE the Live_Map is in the background browser tab, THE Live_Map SHALL pause the 5-second refresh interval to conserve resources.
7. WHEN the Live_Map returns to the foreground, THE Live_Map SHALL immediately resume the 5-second refresh interval and fetch fresh data.
8. IF a polling request to `GET /api/v1/map/traffic-markers` fails, THEN THE Live_Map SHALL retain the last successfully fetched Traffic_Marker data and display a non-blocking warning indicator until the next successful fetch.

---

### Requirement 3: Live Incident Markers

**User Story:** As a city administrator, I want live incident markers on the map, so that I can see the location and type of active incidents at a glance.

#### Acceptance Criteria

1. THE Map_Service SHALL expose a `GET /api/v1/map/incidents` endpoint that returns incidents with `status = 'open'`, with fields: `id`, `type`, `severity` (one of `low`, `medium`, `high`), `latitude`, `longitude`, `location_name`, `description`, and `timestamp` (ISO 8601 UTC); the endpoint SHALL return at most 50 incidents per response.
2. THE Live_Map SHALL render each incident as a distinct icon marker: a warning triangle for Accident, a signal icon for Signal Failure, a cone icon for Road Work; IF an incident has an unrecognized type, THE Live_Map SHALL render a default info-circle icon marker.
3. WHEN a user clicks an Incident_Marker, THE Live_Map SHALL display a popup containing: incident type, severity, location name, description, and reported timestamp in ISO 8601 UTC format.
4. WHILE the Live_Map page is mounted and the browser tab is in the foreground, THE Live_Map SHALL refresh Incident_Markers in the same combined polling cycle as Traffic_Markers (every 5 seconds, single fetch call).
5. IF the Map_Service returns an error for the incidents endpoint, THEN THE Live_Map SHALL retain the last successfully fetched incident data, display a non-blocking warning indicator that persists until the next successful fetch, and not block map interaction.

---

### Requirement 4: Heatmap Overlay

**User Story:** As a city administrator, I want a heatmap overlay on the map, so that I can visualize aggregate congestion intensity across the entire city at once.

#### Acceptance Criteria

1. THE Map_Service SHALL expose a `GET /api/v1/map/heatmap` endpoint that returns an array of heatmap data points, each containing `latitude`, `longitude`, and `intensity` (a float between 0.0 and 1.0).
2. THE Live_Map SHALL render the heatmap as a density layer with opacity 0.7 above the base tile layer using a gradient: intensity 0.0–0.33 maps to green, 0.34–0.66 maps to yellow, and 0.67–1.0 maps to red.
3. THE Live_Map SHALL provide a toggle control in the Filter_Panel to show or hide the Heatmap_Overlay independently of other layers; the toggle SHALL default to off on page load.
4. WHEN the Heatmap_Overlay toggle is switched on, THE Live_Map SHALL fetch fresh heatmap data from the Map_Service and render it within 1 second of the toggle action; IF the fetch fails, THE Live_Map SHALL display a non-blocking warning indicator and not render the heatmap layer.
5. WHILE the Heatmap_Overlay is visible, THE Live_Map SHALL automatically refresh heatmap data every 5 seconds; IF a refresh fetch fails, THE Live_Map SHALL retain the last successfully fetched heatmap data and display a non-blocking warning indicator.

---

### Requirement 5: Animated Vehicle Movement

**User Story:** As a city administrator, I want to see animated vehicle movement on the map, so that I can understand traffic flow direction and speed dynamically.

#### Acceptance Criteria

1. THE Map_Service SHALL expose a `GET /api/v1/map/vehicles` endpoint that returns an array of at most 50 simulated vehicle objects, each containing: `id`, `latitude`, `longitude`, `heading_degrees` (integer in range 0–359), `speed_kmh` (float in range 0–120), and `type` (one of: car, bus, truck).
2. WHEN a vehicle position update is received, THE Live_Map SHALL update each vehicle's icon marker position and rotate the icon to match `heading_degrees`, using a CSS transition of 500ms duration.
3. WHILE the vehicle layer is visible and the browser tab is in the foreground, THE Live_Map SHALL update vehicle positions every 5 seconds by fetching from `GET /api/v1/map/vehicles`.
4. THE Live_Map SHALL provide a toggle control in the Filter_Panel to show or hide animated vehicle markers independently of other layers.
5. WHEN the vehicle layer toggle is switched off, THE Live_Map SHALL remove all vehicle markers from the map, cancel pending vehicle position animations, and suspend the vehicle polling interval.
6. WHEN the vehicle layer toggle is switched on, THE Live_Map SHALL immediately fetch vehicle data and resume the 5-second polling interval.
7. IF a vehicle polling request fails, THEN THE Live_Map SHALL retain the last successfully fetched vehicle positions and display a non-blocking warning indicator until the next successful fetch.

---

### Requirement 6: Map Search and Filter Controls

**User Story:** As a city administrator, I want to search for locations and filter map layers, so that I can focus on specific areas and data types relevant to my current task.

#### Acceptance Criteria

1. THE Live_Map SHALL render a search input field that accepts free-text location queries and matches against the six Mock_Location names (Silk Board, Hebbal, MG Road, Electronic City, Whitefield, KR Puram).
2. WHEN a user submits a search query that matches a known Mock_Location, THE Live_Map SHALL pan and zoom the map to center on that location at zoom level 14 within 500ms.
3. IF a search query matches no known Mock_Location, THEN THE Live_Map SHALL display an inline "Location not found" message below the search input.
4. THE Live_Map SHALL render a Filter_Panel with independent toggle controls for: Traffic_Markers (congestion layer), Incident_Markers (incidents layer), Heatmap_Overlay, and vehicle animation layer.
5. WHEN a filter toggle is switched off, THE Live_Map SHALL remove the corresponding layer from the map within 200ms without a page reload.
6. WHEN a filter toggle is switched on, THE Live_Map SHALL fetch and render the corresponding layer data within 1 second; IF the fetch fails, THE Live_Map SHALL display a non-blocking warning indicator and revert the toggle to the off state.
7. THE Filter_Panel SHALL persist the user's filter selections in browser session storage so that selections survive page navigation within the same session; WHEN the Live_Map page mounts, THE Live_Map SHALL restore filter toggle states from session storage.

---

### Requirement 7: Mini Analytics Panel

**User Story:** As a city administrator, I want a mini analytics panel beside the map, so that I can see summary statistics for the currently visible map area without switching to the Analytics page.

#### Acceptance Criteria

1. THE Live_Map SHALL render a collapsible Mini_Analytics_Panel adjacent to the map displaying: total active incidents in view, average congestion percentage (rounded to one decimal place) across visible markers, highest congestion location name, and average speed (rounded to one decimal place, in km/h) across visible markers.
2. WHEN the map viewport changes (pan or zoom), THE Live_Map SHALL recalculate and update the Mini_Analytics_Panel statistics within 500ms to reflect only the markers currently within the visible bounds.
3. THE Mini_Analytics_Panel SHALL display a Recharts area chart showing congestion trend data for the last 30 minutes using data from `GET /api/v1/map/congestion-trend`; the chart SHALL refresh every 30 seconds; IF the endpoint returns an error, THE Mini_Analytics_Panel SHALL display "Trend data unavailable" in place of the chart.
4. THE Mini_Analytics_Panel SHALL include a collapse/expand toggle button with `aria-label="Toggle analytics panel"`; WHEN collapsed, THE Live_Map SHALL hide the panel and expand the map area to fill the freed space.

---

### Requirement 8: Route Drawing Capability

**User Story:** As a city administrator, I want to draw routes on the map, so that I can visually trace and annotate paths for planning or review purposes.

#### Acceptance Criteria

1. THE Live_Map SHALL provide a "Draw Route" mode toggle button; WHEN activated, THE Live_Map SHALL allow the user to click up to 20 points on the map to define a polyline route; clicks on existing map markers SHALL be ignored in Draw Route mode.
2. WHEN the user clicks a second or subsequent point in Draw Route mode, THE Live_Map SHALL render a polyline connecting all clicked points with a neon cyan stroke color (`#06b6d4`) and a stroke width of 3px.
3. WHEN a new point is added in Draw Route mode, THE Live_Map SHALL update an info bar element displaying the total straight-line distance of the drawn polyline in kilometers to two decimal places.
4. WHEN the user clicks the "Clear Route" button, THE Live_Map SHALL remove all drawn polylines and reset the point list and distance display.
5. WHEN Draw Route mode is deactivated, THE Live_Map SHALL preserve any drawn polylines on the map until the user explicitly clicks "Clear Route".
6. IF the user attempts to add a point beyond the 20-point limit, THE Live_Map SHALL display a toast notification "Maximum 20 points reached" and ignore the click.
7. IF Draw Route mode is deactivated with fewer than 2 points clicked, THE Live_Map SHALL discard the single point without rendering any polyline.

---

### Requirement 9: Current User Location

**User Story:** As a user, I want the map to show my current location, so that I can orient myself relative to Bengaluru traffic conditions.

#### Acceptance Criteria

1. THE Live_Map SHALL render a "My Location" button with `aria-label="Show my location"`; WHEN clicked, THE Live_Map SHALL request the browser Geolocation API for the user's current coordinates with a 10-second timeout.
2. WHEN the Geolocation API returns a position, THE Live_Map SHALL pan the map to center on the user's coordinates and render a pulsing blue dot marker (repeating CSS animation with a 1.5-second cycle) at that position; IF a location marker already exists, THE Live_Map SHALL move the existing marker rather than creating a duplicate.
3. IF the Geolocation API returns a PERMISSION_DENIED error, THEN THE Live_Map SHALL display a toast notification "Location access denied. Please allow location access in your browser settings." that auto-dismisses after 5 seconds, and retain the current map center.
4. IF the Geolocation API returns a POSITION_UNAVAILABLE or TIMEOUT error, THEN THE Live_Map SHALL display a toast notification "Unable to determine your location. Please try again." that auto-dismisses after 5 seconds, and retain the current map center.
5. THE Live_Map SHALL not request geolocation automatically on page load; location access SHALL only be triggered by explicit user action on the "My Location" button.

---

### Requirement 10: WebSocket Live Updates

**User Story:** As a city administrator, I want the map to receive live updates via WebSocket, so that critical traffic changes and new incidents appear instantly without waiting for the polling interval.

#### Acceptance Criteria

1. THE WebSocket_Server SHALL expose a WebSocket endpoint at `ws://[host]/ws/map` that broadcasts traffic and incident update events to all clients that have completed the WebSocket handshake and not yet disconnected.
2. WHEN a new incident is created via `POST /api/v1/incidents`, THE WebSocket_Server SHALL broadcast an `incident_created` event containing the full incident object to all connected Live_Map clients within 1 second.
3. WHEN a Traffic_Marker's congestion_level changes, THE WebSocket_Server SHALL broadcast a `traffic_update` event containing the updated marker data to all connected clients within 1 second.
4. WHEN the Live_Map receives a WebSocket event, THE Live_Map SHALL update the corresponding marker on the map within 500ms without triggering a full data refresh.
5. IF the WebSocket connection is lost, THEN THE Live_Map SHALL fall back to the 5-second polling mechanism within 3 seconds of connection loss and display a "Live updates paused" indicator in the UI.
6. THE Live_Map SHALL attempt to reconnect the WebSocket up to 5 times at 3-second intervals after a connection loss.
7. WHEN the WebSocket connection is re-established, THE Live_Map SHALL resume WebSocket-driven updates, cease polling, and remove the "Live updates paused" indicator.

---

### Requirement 11: Journey Planner Page and Sidebar Integration

**User Story:** As a user, I want a dedicated Journey Planner page accessible from the sidebar, so that I can plan routes between Bengaluru locations with traffic-aware guidance.

#### Acceptance Criteria

1. THE Journey_Planner SHALL render a page at `/journey` accessible via a "Journey Planner" sidebar navigation entry with a navigation icon.
2. THE Journey_Planner SHALL render a source location input field and a destination location input field, each showing autocomplete suggestions limited to the six Mock_Location names, displaying at most 6 suggestions at a time.
3. WHEN the user submits a journey planning request with a valid source and destination (both from known Mock_Locations and not equal to each other), THE Journey_Planner SHALL call `POST /api/v1/routes/plan` and display the returned Route_Suggestions within 2 seconds.
4. IF the user submits a journey planning request with an empty source, empty destination, or source equal to destination, THEN THE Journey_Planner SHALL display an inline validation error and not call the API.
5. WHEN the user selects a Route_Suggestion, THE Journey_Planner SHALL display a map panel showing the selected route as a polyline overlay on the Bengaluru map.
6. IF the `POST /api/v1/routes/plan` request fails or times out, THEN THE Journey_Planner SHALL display an error message "Route service temporarily unavailable. Please try again." and not display any route cards.
7. THE Journey_Planner SHALL be fully responsive, adapting its layout to a stacked single-column view on viewports below 768px width (minimum 320px).

---

### Requirement 12: Multiple Route Suggestions

**User Story:** As a user, I want multiple route options with different optimization criteria, so that I can choose the route that best fits my priorities.

#### Acceptance Criteria

1. THE Route_Service SHALL return exactly three Route_Suggestions for any valid source-destination pair (both from known Mock_Locations, not equal): one optimized for shortest distance, one for fastest ETA, and one for least congestion.
2. EACH Route_Suggestion SHALL include: `route_id`, `label` (one of "Shortest", "Fastest", "Least Congestion"), `distance_km` (float, one decimal place), `eta_minutes` (integer), `fuel_litres` (float, two decimal places), `co2_grams` (integer), `risk_level` (one of low/medium/high), `waypoints` (array of `{lat, lng}` objects), and `congestion_segments` (array of segment congestion levels).
3. THE Journey_Planner SHALL render each Route_Suggestion as a selectable card displaying label, distance (km to one decimal), ETA (minutes), fuel estimate (litres to two decimals), and CO2 estimate (grams as integer).
4. WHEN the user selects a Route_Suggestion card, THE Journey_Planner SHALL highlight the selected card with a `border-primary-500` border and render its polyline at full opacity, while reducing the opacity of all other route polylines to 0.3.
5. THE Journey_Planner SHALL visually distinguish the three route types using different polyline colors: blue (`#3b82f6`) for Shortest, green (`#22c55e`) for Fastest, and cyan (`#06b6d4`) for Least Congestion.
6. IF the Route_Service returns an error or fewer than three Route_Suggestions, THEN THE Journey_Planner SHALL display an error message "Unable to load routes. Please try again." and not render any route cards.

---

### Requirement 13: ETA, Distance, Fuel, and CO2 Estimation

**User Story:** As a user, I want to see ETA, distance, fuel consumption, and CO2 emission estimates for each route, so that I can make an informed and environmentally conscious travel decision.

#### Acceptance Criteria

1. THE Route_Service SHALL calculate `distance_km` as the sum of geodesic distances between consecutive waypoints in the route.
2. WHEN computing `eta_minutes` for a Route_Suggestion, THE Route_Service SHALL use the following speed baselines per congestion_level: `low` = 50 km/h, `moderate` = 30 km/h, `heavy` = 15 km/h, applied per road segment.
3. THE Route_Service SHALL calculate `fuel_litres` using the formula: `distance_km * 0.08` (assuming 8 litres per 100 km as a default vehicle efficiency baseline).
4. THE Route_Service SHALL calculate `co2_grams` using the formula: `round(fuel_litres * 2310)` (standard petrol CO2 factor of 2310 g/litre).
5. THE Journey_Planner SHALL display ETA in minutes, distance in kilometres to one decimal place, fuel in litres to two decimal places, and CO2 in grams rounded to the nearest integer.
6. WHEN a congestion_level transition occurs on any segment of the active route, THE Route_Service SHALL recalculate and return updated `eta_minutes` values reflecting the new congestion levels; `fuel_litres` and `co2_grams` SHALL remain unchanged as they are distance-based.
7. IF congestion data is unavailable when computing ETA, THEN THE Route_Service SHALL fall back to the `low` speed baseline (50 km/h) for affected segments and include a `congestion_data_stale: true` flag in the response.

---

### Requirement 14: Traffic-Aware Routing and Dynamic Rerouting

**User Story:** As a user, I want the journey planner to account for live traffic and alert me when congestion increases on my chosen route, so that I can reroute proactively.

#### Acceptance Criteria

1. THE Route_Service SHALL incorporate congestion_level data no older than 60 seconds from Traffic_Markers when computing ETA for each Route_Suggestion.
2. WHILE a user has an active Route_Suggestion selected, THE Journey_Planner SHALL poll `GET /api/v1/routes/{route_id}/congestion` every 30 seconds to check for congestion changes.
3. WHEN the congestion on any segment of the active route transitions to `heavy` from a lower level, THE Journey_Planner SHALL display a Rerouting_Alert notification; the alert SHALL be raised only once per transition event and SHALL NOT be re-raised while already visible.
4. WHILE the Rerouting_Alert is visible, THE Journey_Planner SHALL display an "Update Route" button.
5. WHEN the "Update Route" button is clicked, THE Journey_Planner SHALL fetch and display a new set of Route_Suggestions reflecting current traffic conditions; IF the fetch fails, THE Journey_Planner SHALL display an error message "Unable to update route. Please try again." and dismiss the Rerouting_Alert.
6. IF the `GET /api/v1/routes/{route_id}/congestion` polling request fails, THEN THE Journey_Planner SHALL retain the last known congestion state and resume polling on the next successful response.

---

### Requirement 15: Public Transport Suggestions

**User Story:** As a user, I want to see public transport options alongside driving routes, so that I can consider alternatives to private vehicle travel.

#### Acceptance Criteria

1. THE Route_Service SHALL expose a `GET /api/v1/routes/public-transport` endpoint that accepts `source` and `destination` as required query parameters (matching Mock_Location names) and returns a JSON array of at most 5 mock public transport options, each containing: `mode` (Bus or Metro), `line_name`, `departure_time` (HH:MM format), `arrival_time` (HH:MM format), `fare_inr` (integer), and `stops` (array of stop name strings, maximum 10 stops per option).
2. WHEN the Journey_Planner displays route planning results, THE Journey_Planner SHALL render a "Public Transport" tab alongside the route suggestion cards listing all returned options; IF no options are returned, THE Journey_Planner SHALL display "No public transport options available for this route." within the tab.
3. WHEN the user selects a public transport option, THE Journey_Planner SHALL display the transit stops as markers on the map connected by a dashed polyline.
4. THE Journey_Planner SHALL display the fare in Indian Rupees (₹) as a whole number and the total journey duration in whole minutes (calculated as the difference between `arrival_time` and `departure_time`) for each public transport option.
5. IF the Route_Service returns an error for the `GET /api/v1/routes/public-transport` endpoint, THEN THE Journey_Planner SHALL display an error message indicating that public transport data is unavailable within the "Public Transport" tab and retain any previously loaded options if available.

---

### Requirement 16: Route Risk Alerts

**User Story:** As a user, I want to see risk alerts for routes, so that I can avoid dangerous or high-risk road segments.

#### Acceptance Criteria

1. THE Route_Service SHALL assign `risk_level` to each Route_Suggestion based on active incidents within 500m of any waypoint: `low` = 0 incidents or only `low`-severity incidents; `medium` = 1–2 `medium`-severity incidents or any combination totaling 1–2; `high` = any `high`-severity incident or 3 or more incidents of any severity.
2. THE Journey_Planner SHALL display the `risk_level` as a color-coded badge on each Route_Suggestion card: green for low, yellow for medium, red for high.
3. WHEN a Route_Suggestion has `risk_level` of `high`, THE Journey_Planner SHALL display an inline alert listing up to 5 contributing incidents, each showing: incident type, severity, and location name.
4. WHILE a Route_Suggestion is selected, THE Journey_Planner SHALL display incident markers along the selected route polyline on the map for all incidents within 500m of any waypoint, using the same incident type icons as the Live_Map module.

---

### Requirement 17: Save Recent Journeys and Favorite Routes

**User Story:** As a user, I want to save recent journeys and mark favorite routes, so that I can quickly re-plan frequently traveled routes.

#### Acceptance Criteria

1. WHEN a user successfully plans a journey, THE Journey_Planner SHALL automatically save the journey as a Recent_Journey entry containing: source, destination, selected route label, distance, ETA, and timestamp.
2. THE Journey_Planner SHALL retain a maximum of 10 Recent_Journey entries; WHEN a new journey is saved and the limit is reached, THE Journey_Planner SHALL remove the oldest entry.
3. THE Journey_Planner SHALL display a "Recent Journeys" panel listing saved Recent_Journey entries; WHEN the user clicks a Recent_Journey entry, THE Journey_Planner SHALL pre-fill the source and destination inputs and re-plan the route.
4. THE Journey_Planner SHALL provide a star/bookmark icon on each Route_Suggestion card; WHEN clicked, THE Journey_Planner SHALL save the route as a Favorite_Route; WHEN clicked again on an already-favorited route, THE Journey_Planner SHALL remove it from Favorite_Routes (toggle behavior).
5. THE Journey_Planner SHALL retain a maximum of 50 Favorite_Route entries; IF a user attempts to save a Favorite_Route when the limit is reached, THE Journey_Planner SHALL display a toast notification "Favorites limit reached. Remove a favorite to add a new one." and not save the new entry.
6. IF a user attempts to save a Favorite_Route that is already saved (same source, destination, and route label), THE Journey_Planner SHALL not create a duplicate entry.
7. THE Journey_Planner SHALL display a "Favorites" panel listing saved Favorite_Routes; WHEN the user clicks a Favorite_Route entry, THE Journey_Planner SHALL pre-fill the source and destination inputs and re-plan the route.
8. THE Journey_Planner SHALL persist Recent_Journey and Favorite_Route data in browser local storage so that data survives page refreshes; IF local storage is unavailable, THE Journey_Planner SHALL display a non-blocking warning "Journey history unavailable in this browser." and continue operating without persistence.

---

### Requirement 18: Voice Search UI

**User Story:** As a user, I want to use voice input to enter source and destination locations, so that I can plan journeys hands-free.

#### Acceptance Criteria

1. THE Journey_Planner SHALL render a microphone icon button adjacent to each location input field.
2. WHEN the user clicks the microphone button, THE Journey_Planner SHALL request access to the browser Web Speech API and begin capturing audio input; THE Journey_Planner SHALL display a visual active-listening indicator (e.g., pulsing microphone icon) while capturing; THE Journey_Planner SHALL stop capturing after 10 seconds if no result is returned.
3. WHEN the Web Speech API returns a transcript, THE Journey_Planner SHALL populate the corresponding location input field with the transcript text and trigger the autocomplete suggestion lookup.
4. IF the user denies microphone permission, THEN THE Journey_Planner SHALL display a toast notification "Microphone access denied. Please allow microphone access in your browser settings." and restore the input field to its value before the microphone button was clicked.
5. IF the browser does not support the Web Speech API, THEN THE Journey_Planner SHALL hide the microphone button and not display any error related to voice search.
6. IF the Web Speech API returns an error during capture, THEN THE Journey_Planner SHALL display a toast notification "Voice input failed. Please type your location." and restore the input field to its value before the microphone button was clicked.

---

### Requirement 19: AI Traffic Prediction and Congestion Forecast

**User Story:** As a city administrator, I want AI-generated congestion forecasts for the next hour, so that I can proactively manage traffic before congestion peaks.

#### Acceptance Criteria

1. THE Prediction_Service SHALL expose a `GET /api/v1/prediction/congestion-forecast` endpoint that returns a 60-minute forecast as an array of 12 data points (one per 5-minute interval), each containing: `timestamp` (ISO 8601 UTC), `location_name`, `predicted_congestion_percent` (integer 0–100), and `confidence_percent` (integer 0–100).
2. WHEN the Mini_Analytics_Panel is visible, THE Live_Map SHALL render an "AI Prediction" card displaying the congestion forecast as a Recharts line chart with time on the x-axis and `predicted_congestion_percent` on the y-axis; the chart SHALL refresh every 60 seconds by re-fetching the forecast endpoint.
3. THE Journey_Planner SHALL display an "AI Traffic Prediction" section showing the forecast for Mock_Locations present in the selected route's waypoints array.
4. THE Prediction_Service SHALL generate forecasts using a time-series model based on historical mock traffic patterns for the six Mock_Locations.
5. WHEN the `confidence_percent` for any data point is below 60, THE Live_Map SHALL render that data point as a hollow/outlined marker with a warning icon tooltip on the chart.
6. IF the Prediction_Service returns an error, THEN THE Live_Map SHALL display "Forecast unavailable" in place of the AI Prediction chart and THE Journey_Planner SHALL hide the "AI Traffic Prediction" section.

---

### Requirement 20: Smart Route Recommendation Engine

**User Story:** As a user, I want the system to proactively recommend the best route based on current and predicted traffic, so that I receive intelligent guidance without manually comparing options.

#### Acceptance Criteria

1. THE Route_Service SHALL designate one Route_Suggestion per planning request as the "Recommended" route based on a weighted score: `score = (1 - normalized_eta) * 0.4 + (1 - congestion_rank/2) * 0.4 + (1 - risk_rank/2) * 0.2`, where `congestion_rank` maps `low=0`, `moderate=1`, `heavy=2` and `risk_rank` maps `low=0`, `medium=1`, `high=2`; ties SHALL be broken by lowest `eta_minutes`.
2. THE Journey_Planner SHALL visually highlight the recommended Route_Suggestion card with a "Recommended" badge and a `border-primary-500` glowing cyan border.
3. WHEN a journey is planned more than 10 minutes in the future, THE Route_Service SHALL incorporate Prediction_Service forecast data when computing the recommended route's ETA; IF the Prediction_Service is unavailable, THE Route_Service SHALL fall back to current congestion data.
4. WHEN the user has not performed a click, hover, or keyboard focus on any route card within 5 seconds of results loading, THE Journey_Planner SHALL automatically select and display the recommended route on the map.

---

### Requirement 21: Backend API for Map and Route Services

**User Story:** As a developer, I want well-structured backend API endpoints for map data and route planning, so that the frontend modules can reliably fetch and display traffic information.

#### Acceptance Criteria

1. THE Map_Service SHALL implement the following endpoints: `GET /api/v1/map/traffic-markers`, `GET /api/v1/map/incidents`, `GET /api/v1/map/heatmap`, `GET /api/v1/map/vehicles`, `GET /api/v1/map/congestion-trend`.
2. THE Route_Service SHALL implement the following endpoints: `POST /api/v1/routes/plan`, `GET /api/v1/routes/{route_id}/congestion`, `GET /api/v1/routes/public-transport`.
3. THE Prediction_Service SHALL implement: `GET /api/v1/prediction/congestion-forecast`.
4. ALL Map_Service, Route_Service, and Prediction_Service endpoints SHALL require a valid JWT bearer token in the `Authorization` header; requests without a valid token SHALL return HTTP 401 with a JSON body `{"detail": "Unauthorized"}`.
5. ALL endpoints SHALL return responses in JSON format with HTTP 200 for success, HTTP 400 for invalid request parameters with a JSON body `{"detail": "<error description>"}`, HTTP 401 for missing or invalid authentication, and HTTP 500 for internal server errors with a JSON body `{"detail": "Internal server error"}`.
6. WHEN the application starts, THE Map_Service SHALL seed mock data for all six Mock_Locations with the following coordinate ranges: latitude 12.85–13.10, longitude 77.45–77.75; traffic values SHALL be randomized within: `vehicle_count` 50–500, `speed_kmh` 5–80, `congestion_percent` 0–100.
7. WHEN `POST /api/v1/routes/plan` is called, THE Route_Service SHALL generate mock waypoints between source and destination using the six Mock_Locations as graph nodes; each route SHALL contain a minimum of 3 waypoints (source, at least one intermediate Mock_Location, destination), each as a `{lat, lng}` object.

---

### Requirement 22: UI/UX — Dark Cyber Theme and Animations

**User Story:** As a user, I want the Live Map and Journey Planner modules to match the existing dark cyber/futuristic UI theme, so that the new modules feel cohesive with the rest of the dashboard.

#### Acceptance Criteria

1. THE Live_Map and THE Journey_Planner SHALL use the existing Tailwind CSS dark navy background (`bg-dark-800`), glassmorphism card styles (`glass-card`), and neon cyan accent colors (`text-primary-400`, `border-primary-500`) consistent with the existing dashboard components.
2. WHEN the Live_Map or Journey_Planner page mounts, THE page SHALL animate in with a fade-in transition of 300ms duration using a CSS opacity transition from 0 to 1.
3. WHEN Journey_Planner route suggestion cards are first rendered, EACH card SHALL animate in with a slide-up effect (translateY from 20px to 0) and fade-in (opacity 0 to 1) over 250ms, with a stagger delay of 100ms between consecutive cards.
4. THE Live_Map marker popups SHALL use glassmorphism styling with a semi-transparent dark background (`bg-dark-800/80`) and a `border-primary-500` cyan border.
5. THE Live_Map and THE Journey_Planner SHALL use Lucide React icons consistently with the existing icon set used across the dashboard.
6. THE Live_Map and THE Journey_Planner SHALL use Recharts for all chart components, styled with the existing dark theme color palette (`#06b6d4` for primary series, `#1e293b` for chart backgrounds).

---

### Requirement 23: Non-Functional — Performance and Responsiveness

**User Story:** As a user, I want the Live Map and Journey Planner to load and respond quickly, so that I can use them effectively in time-sensitive traffic management scenarios.

#### Acceptance Criteria

1. THE Live_Map SHALL complete initial map render and display the first set of Traffic_Markers within 3 seconds of page navigation on a standard broadband connection.
2. THE Journey_Planner SHALL display Route_Suggestions within 2 seconds of the user submitting a journey planning request.
3. THE Live_Map SHALL maintain a frame rate of at least 30 frames per second during vehicle animation on devices with a minimum of 4GB RAM.
4. THE Live_Map and THE Journey_Planner SHALL render correctly on viewport widths from 320px (mobile) to 2560px (4K desktop).
5. THE Map_Service and THE Route_Service SHALL respond to all API requests within 500ms under normal load conditions (fewer than 50 concurrent users).

---

### Requirement 24: Non-Functional — Accessibility

**User Story:** As a user with accessibility needs, I want the Live Map and Journey Planner to be usable with keyboard navigation and screen readers, so that the modules are inclusive.

#### Acceptance Criteria

1. THE Live_Map and THE Journey_Planner SHALL provide descriptive `aria-label` attributes on all interactive controls including map buttons, filter toggles, route cards, and input fields.
2. THE Live_Map marker popups SHALL be keyboard-focusable and closable via the Escape key.
3. THE Journey_Planner route suggestion cards SHALL be navigable via Tab key and selectable via Enter key.
4. THE Live_Map and THE Journey_Planner SHALL maintain a minimum color contrast ratio of 4.5:1 for all text elements against their backgrounds, in accordance with WCAG 2.1 AA guidelines.

---

### Requirement 25: Bonus — Weather Overlay

**User Story:** As a city administrator, I want an optional weather overlay on the Live Map, so that I can correlate traffic conditions with current weather events.

#### Acceptance Criteria

1. WHERE the weather overlay feature is enabled, THE Live_Map SHALL display weather condition icons (rain, fog, clear) at key Mock_Locations fetched from a mock weather data endpoint `GET /api/v1/map/weather`.
2. WHERE the weather overlay feature is enabled, THE Live_Map SHALL render a weather legend in the Filter_Panel explaining each weather icon.
3. THE Live_Map SHALL provide a toggle in the Filter_Panel to enable or disable the weather overlay independently of other layers.

---

### Requirement 26: Bonus — Emergency Vehicle Tracking

**User Story:** As a city administrator, I want to see emergency vehicles on the map, so that I can monitor their movement and clear routes proactively.

#### Acceptance Criteria

1. WHERE the emergency vehicle tracking feature is enabled, THE Map_Service SHALL expose `GET /api/v1/map/emergency-vehicles` returning mock emergency vehicle positions with fields: `id`, `type` (Ambulance, Fire Truck, Police), `latitude`, `longitude`, `heading_degrees`, and `status` (active/standby).
2. WHERE the emergency vehicle tracking feature is enabled, THE Live_Map SHALL render emergency vehicles as distinct animated markers with a flashing red indicator.
3. WHEN an emergency vehicle marker is clicked, THE Live_Map SHALL display a popup showing vehicle type, status, and last updated timestamp.

---

## Correctness Properties for Property-Based Testing

The following properties define invariants and round-trip behaviors that SHALL hold across all valid inputs and are suitable for property-based testing.

### Property 1: Congestion Level Classification Invariant

For any `congestion_percent` value in the range [0, 100], the Map_Service congestion classification function SHALL produce exactly one of the three valid Congestion_Level values (`low`, `moderate`, `heavy`), and the mapping SHALL be monotonically non-decreasing (a higher congestion_percent SHALL never produce a lower-severity level than a lower congestion_percent).

- **Type**: Invariant + Metamorphic
- **Inputs**: Any integer in [0, 100]
- **Property**: `classify(x) ∈ {low, moderate, heavy}` AND `x1 ≤ x2 → severity_rank(classify(x1)) ≤ severity_rank(classify(x2))`

### Property 2: Route Estimation Round-Trip Consistency

For any Route_Suggestion returned by the Route_Service, the CO2 estimate SHALL equal `fuel_litres * 2310` and the fuel estimate SHALL equal `distance_km * 0.08`. These derived values SHALL be consistent regardless of the route label or optimization type.

- **Type**: Invariant (derived value consistency)
- **Inputs**: Any Route_Suggestion object
- **Property**: `co2_grams == round(fuel_litres * 2310)` AND `abs(fuel_litres - distance_km * 0.08) < 0.001`

### Property 3: Recent Journey Bounded Collection

For any sequence of journey planning operations, the Recent_Journey collection SHALL never exceed 10 entries. After any number of save operations, `len(recent_journeys) ≤ 10` SHALL hold.

- **Type**: Invariant
- **Inputs**: Any sequence of save operations (length 0 to N)
- **Property**: `len(recent_journeys) ≤ 10` after every operation

### Property 4: Filter Toggle Idempotence

Toggling a map layer filter off and then on SHALL produce the same set of visible markers as the initial state. Applying the same toggle twice SHALL return to the original visibility state.

- **Type**: Idempotence / Round-trip
- **Inputs**: Any filter state and any sequence of double-toggle operations
- **Property**: `toggle(toggle(state)) == state` for all filter controls

### Property 5: Route Recommendation Score Monotonicity

For any two Route_Suggestions A and B where A has a strictly lower ETA, lower congestion rank, and lower risk rank than B, the Route_Service recommendation engine SHALL assign A a higher recommendation score than B.

- **Type**: Metamorphic
- **Inputs**: Pairs of Route_Suggestion objects with known relative rankings
- **Property**: `score(A) > score(B)` when `eta(A) < eta(B)` AND `congestion_rank(A) < congestion_rank(B)` AND `risk_rank(A) < risk_rank(B)`

### Property 6: Heatmap Intensity Bounds

For any heatmap data point returned by `GET /api/v1/map/heatmap`, the `intensity` field SHALL be a float in the closed interval [0.0, 1.0].

- **Type**: Invariant
- **Inputs**: Any heatmap response from the Map_Service
- **Property**: `0.0 ≤ point.intensity ≤ 1.0` for all points in the response

### Property 7: Congestion Forecast Temporal Ordering

For any congestion forecast returned by `GET /api/v1/prediction/congestion-forecast`, the 12 data points SHALL be in strictly ascending timestamp order, and consecutive timestamps SHALL differ by exactly 5 minutes.

- **Type**: Invariant
- **Inputs**: Any forecast response
- **Property**: `forecast[i].timestamp < forecast[i+1].timestamp` AND `forecast[i+1].timestamp - forecast[i].timestamp == 5 minutes` for all i in [0, 10]

### Property 8: WebSocket Event Consistency

For any incident created via `POST /api/v1/incidents`, the WebSocket_Server SHALL broadcast an `incident_created` event whose payload is structurally identical to the HTTP response body of the creation request (same `id`, `type`, `severity`, `location`, `description`, `timestamp`).

- **Type**: Round-trip / Consistency
- **Inputs**: Any valid incident creation payload
- **Property**: `ws_event.payload == http_response_body` for all fields

