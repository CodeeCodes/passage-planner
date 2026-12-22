import { useEffect, useState } from "react";

export const EXAMPLES = [
  {
    name: "Cape Town to Saldanha Bay",
    points: [
      [18.4225, -33.8955],
      [18.33, -33.86],
      [17.98, -33.55],
      [17.9, -33.18],
      [17.911, -33.064],
      [17.957, -33.057],
      [17.98, -33.048],
    ],
  },
  {
    name: "Antibes to Calvi",
    points: [
      [7.137, 43.587],
      [7.16, 43.56],
      [8.77, 42.6],
      [8.762, 42.572],
    ],
  },
  {
    name: "Fort Lauderdale to Nassau",
    points: [
      [-80.09, 26.093],
      [-79.1, 26.1],
      [-77.75, 25.9],
      [-77.4, 25.12],
      [-77.355, 25.09],
    ],
  },
];

export const BOAT = {
  speed: 12,
  burn: 90,
  reserve: 30,
  maxWind: 25,
  maxSea: 2,
};

export const newId = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const pad = (number) => String(number).padStart(2, "0");
// The time as a date and time box wants it
export const toInput = (time) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
export const tomorrow = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(8, 0, 0, 0);
  return toInput(date);
};
// A plan opened after its departure moves to tomorrow, so it gets a forecast
export const freshen = (depart) =>
  depart && Date.parse(depart) > Date.now() - 3600000 ? depart : tomorrow();

// A route in the address: #name=...&route=lat,lon;lat,lon
export const toHash = ({ name, points }) =>
  `#${new URLSearchParams({
    name,
    route: points.map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join(";"),
  })}`;

export const fromHash = (hash) => {
  const params = new URLSearchParams(hash.slice(1));
  const points = (params.get("route") || "")
    .split(";")
    .map((pair) => pair.split(",").map(Number).reverse())
    .filter(
      (point) =>
        point.length === 2 &&
        point.every(Number.isFinite) &&
        Math.abs(point[1]) <= 85 &&
        Math.abs(point[0]) <= 180
    )
    .slice(0, 100);
  if (points.length < 2) return null;
  return { name: (params.get("name") || "Shared passage").slice(0, 60), points };
};

const escape = (text) =>
  text.replace(/[<>&"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

// A route file that chart plotters and navigation apps can open
export const toGpx = ({ name, points }) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Passage Planner" xmlns="http://www.topografix.com/GPX/1/1">
  <rte>
    <name>${escape(name)}</name>
${points
  .map(
    ([lon, lat], i) =>
      `    <rtept lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><name>WP${i + 1}</name></rtept>`
  )
  .join("\n")}
  </rte>
</gpx>
`;

// State that is kept on this device
export const useStored = (key, initial) => {
  const [value, setValue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error("Couldn't save on this device", error);
    }
  }, [key, value]);
  return [value, setValue];
};
