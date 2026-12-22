import { positionAt } from "./nav";

const HOUR = 3600000;
const MOST_STOPS = 16;
export const DAYS = 10;

// Times and places along the way to get a forecast for: every hour or more
export const stopsOf = (points, legs, total, speed, depart) => {
  const hours = total / speed;
  if (!(hours > 0) || !Number.isFinite(depart)) return [];
  const every = Math.max(1, Math.ceil(hours / (MOST_STOPS - 1)));
  const times = [];
  for (let hour = 0; hour < hours - every / 3; hour += every) times.push(hour);
  times.push(hours);
  return times.map((hour) => ({
    time: depart + hour * HOUR,
    ...positionAt(points, legs, hour * speed),
  }));
};

const ask = async (url, stops, fields, signal) => {
  const params = new URLSearchParams({
    latitude: stops.map(({ point }) => point[1].toFixed(3)).join(),
    longitude: stops.map(({ point }) => point[0].toFixed(3)).join(),
    hourly: fields.join(),
    wind_speed_unit: "kn",
    timeformat: "unixtime",
    forecast_days: DAYS,
  });
  const response = await fetch(`${url}?${params}`, { signal });
  if (!response.ok) throw new Error(`The forecast answered ${response.status}`);
  const places = [await response.json()].flat();
  // The values for the hour nearest to when the boat is there
  return stops.map(({ time }, i) => {
    const { hourly } = places[i];
    const at = hourly.time.findIndex((hour) => Math.abs(hour * 1000 - time) <= HOUR / 2);
    return fields.map((field) => (at < 0 ? null : hourly[field][at]));
  });
};

// Wind and waves come from two services, so one can fail without the other
export const getForecast = async (stops, signal) => {
  const [wind, sea] = await Promise.allSettled([
    ask(
      "https://api.open-meteo.com/v1/forecast",
      stops,
      ["wind_speed_10m", "wind_gusts_10m", "wind_direction_10m"],
      signal
    ),
    ask("https://marine-api.open-meteo.com/v1/marine", stops, ["wave_height"], signal),
  ]);
  for (const { reason } of [wind, sea]) {
    if (reason && !signal?.aborted) console.error(reason);
  }
  return {
    windFailed: wind.status === "rejected",
    seaFailed: sea.status === "rejected",
    stops: stops.map((stop, i) => {
      const [speed, gust, from] = wind.value?.[i] || [null, null, null];
      return { ...stop, wind: speed, gust, from, sea: sea.value?.[i][0] ?? null };
    }),
  };
};
