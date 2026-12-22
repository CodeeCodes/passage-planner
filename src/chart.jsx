import React, { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { distance, between, showPosition } from "./nav";

maplibregl.setWorkerUrl(workerUrl);

const ROUTE = "#ff5cab"; // Charts are printed with magenta for routes and notes
const LAND = "#3a3722";
const SEA = "#0c2c3a";

const collection = (features) => ({ type: "FeatureCollection", features });
const feature = (type, coordinates, properties = {}) => ({
  type: "Feature",
  properties,
  geometry: { type, coordinates },
});

// Turns the plain dark map into a chart for the night: no roads, clear coastline
const recolour = (map) => {
  for (const layer of map.getStyle().layers) {
    const source = layer["source-layer"];
    if (layer.type === "background") {
      map.setPaintProperty(layer.id, "background-color", LAND);
    } else if (source === "water") {
      map.setPaintProperty(layer.id, "fill-color", SEA);
    } else if (source === "place" || source === "water_name") {
      map.setPaintProperty(layer.id, "text-color", source === "place" ? "#d5cfa9" : "#7fb0c4");
      map.setPaintProperty(layer.id, "text-halo-color", source === "place" ? "#24220f" : SEA);
    } else {
      map.setLayoutProperty(layer.id, "visibility", "none");
    }
  }
};

const addLayers = (map) => {
  const water = map.getStyle().layers.find((layer) => layer["source-layer"] === "water");
  map.addLayer({
    id: "coast",
    type: "line",
    source: water.source,
    "source-layer": "water",
    paint: { "line-color": "#8d8453", "line-width": 1 },
  });
  map.addSource("seamarks", {
    type: "raster",
    tiles: ["https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png"],
    tileSize: 256,
    minzoom: 9,
    maxzoom: 18,
    attribution: '<a href="https://www.openseamap.org">OpenSeaMap</a>',
  });
  map.addLayer({ id: "seamarks", type: "raster", source: "seamarks", minzoom: 9 });
  map.addSource("route", { type: "geojson", data: collection([]) });
  map.addLayer({
    id: "route",
    type: "line",
    source: "route",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ROUTE, "line-width": 3 },
  });
  map.addSource("wind", { type: "geojson", data: collection([]) });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  // Drawn at twice its size, to stay sharp
  const pen = canvas.getContext("2d");
  pen.fillStyle = pen.strokeStyle = "#fff";
  pen.lineWidth = 7;
  pen.beginPath();
  pen.moveTo(24, 46);
  pen.lineTo(24, 16);
  pen.stroke();
  pen.beginPath();
  pen.moveTo(24, 1);
  pen.lineTo(37, 21);
  pen.lineTo(11, 21);
  pen.fill();
  // The map style has an "arrow" of its own, so this needs another name
  map.addImage("wind_arrow", pen.getImageData(0, 0, 48, 48), { pixelRatio: 2 });
  map.addLayer({
    id: "wind",
    type: "symbol",
    source: "wind",
    layout: {
      "icon-image": "wind_arrow",
      "icon-rotate": ["get", "to"],
      "icon-rotation-alignment": "map",
      "icon-size": 1.3,
      "icon-allow-overlap": false,
    },
  });
};

// Legs that pass over land for a while, judged by the water drawn on the screen
const legsOverLand = (map, points) => {
  const { clientWidth, clientHeight } = map.getContainer();
  return points.slice(1).flatMap((point, i) => {
    const from = map.project(points[i]);
    const to = map.project(point);
    const samples = Math.min(700, Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 3));
    let run = 0;
    for (let k = 1; k < samples; k++) {
      const spot = map.project(between(points[i], point, k / samples));
      const seen =
        spot.x > 0 && spot.y > 0 && spot.x < clientWidth && spot.y < clientHeight;
      const wet = !seen || map.queryRenderedFeatures([spot.x, spot.y], { layers: ["water"] }).length;
      run = wet ? 0 : run + 1;
      if (run === 2) return [i];
    }
    return [];
  });
};

export default function Chart({ points, stops, adding, onAdd, onMove, onLand, fitKey }) {
  const boxRef = useRef(null);
  const [map, setMap] = useState(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({});
  latest.current = { points, onAdd, onMove, onLand };

  useEffect(() => {
    let created;
    try {
      created = new maplibregl.Map({
        container: boxRef.current,
        style: "https://tiles.openfreemap.org/styles/dark",
        center: [18.2, -33.5],
        zoom: 8,
        maxZoom: 16,
        dragRotate: false,
        pitchWithRotate: false,
        // On a phone the page has to scroll past the chart
        cooperativeGestures: window.matchMedia("(max-width: 860px)").matches,
        attributionControl: { compact: true },
      });
    } catch (error) {
      console.error(error);
      setFailed(true);
      return;
    }
    created.touchZoomRotate.disableRotation();
    created.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    created.addControl(new maplibregl.ScaleControl({ unit: "nautical" }));
    created.on("load", () => {
      recolour(created);
      addLayers(created);
      setMap(created);
    });
    created.on("idle", () => {
      if (created.getLayer("route")) {
        latest.current.onLand(legsOverLand(created, latest.current.points));
      }
    });
    // Without the style there is no chart at all; a single missing tile is fine
    created.on("error", ({ error }) => {
      console.error(error);
      if (!created.getSource("route") && !created.isStyleLoaded()) setFailed(true);
    });
    return () => {
      setMap(null);
      created.remove();
    };
  }, []);

  useEffect(() => {
    map?.getSource("route").setData(collection([feature("LineString", points)]));
  }, [map, points]);

  // The waypoints can be dragged
  useEffect(() => {
    if (!map) return;
    const markers = points.map((point, i) => {
      const element = document.createElement("div");
      element.className = "waypoint";
      element.textContent = i + 1;
      const marker = new maplibregl.Marker({ element, draggable: true })
        .setLngLat(point)
        .addTo(map);
      element.setAttribute("aria-label", `Waypoint ${i + 1}, ${showPosition(point)}`);
      const position = () => {
        const { lng, lat } = marker.getLngLat();
        return [lng, lat];
      };
      marker.on("drag", () => {
        const moved = points.map((other, k) => (k === i ? position() : other));
        map.getSource("route").setData(collection([feature("LineString", moved)]));
      });
      marker.on("dragend", () => latest.current.onMove(i, position()));
      return marker;
    });
    return () => markers.forEach((marker) => marker.remove());
  }, [map, points]);

  useEffect(() => {
    map?.getSource("wind").setData(
      collection(
        stops
          .filter(({ from }) => from !== null && from !== undefined)
          .map(({ point, from }) => feature("Point", point, { to: from + 180 }))
      )
    );
  }, [map, stops]);

  // Show all of a passage when another one is opened, but not while drawing
  useEffect(() => {
    const { points } = latest.current;
    if (!map || points.length < 2) return;
    const box = points.reduce(
      (bounds, point) => bounds.extend(point),
      new maplibregl.LngLatBounds(points[0], points[0])
    );
    map.fitBounds(box, {
      padding: { top: 84, bottom: 56, left: 48, right: 56 },
      maxZoom: 13,
      duration: 0,
    });
  }, [map, fitKey]);

  useEffect(() => {
    if (!map || !adding) return;
    const tap = ({ lngLat, originalEvent }) => {
      if (originalEvent.target.closest?.(".waypoint")) return;
      const point = [lngLat.wrap().lng, lngLat.lat];
      const last = latest.current.points.at(-1);
      if (last && distance(last, point) < 0.01) return;
      latest.current.onAdd(point);
    };
    map.on("click", tap);
    return () => map.off("click", tap);
  }, [map, adding]);

  return (
    <div className={adding ? "chart adding" : "chart"}>
      <div ref={boxRef} />
      {failed && <p role="alert">The chart couldn't load. Please try again later.</p>}
    </div>
  );
}
