import React from "react";
import { DAYS } from "./forecast";
import { showTime, side } from "./nav";

const most = (stops, name) =>
  stops.reduce(
    (best, stop) =>
      stop[name] !== null && (!best || stop[name] > best[name]) ? stop : best,
    null
  );

export default function Weather({ forecast, ready, depart, boat }) {
  if (!ready) return <p>Add at least two waypoints, a speed and a departure time.</p>;
  if (depart > Date.now() + DAYS * 86400000) {
    return <p>The forecast covers the next {DAYS} days. Choose an earlier departure.</p>;
  }
  if (!forecast) return <p role="status">Getting the forecast...</p>;

  const { stops, windFailed, seaFailed } = forecast;
  if (windFailed && seaFailed) {
    return <p role="alert">The forecast isn't available right now.</p>;
  }
  const wind = most(stops, "wind");
  const sea = most(stops, "sea");
  const tooWindy = (stop) => boat.maxWind !== "" && stop.wind > boat.maxWind;
  const tooRough = (stop) => boat.maxSea !== "" && stop.sea > boat.maxSea;
  const over = stops.filter((stop) => tooWindy(stop) || tooRough(stop));
  const unknown = stops.some((stop) => stop.wind === null || stop.sea === null);

  return (
    <>
      <p className={over.length ? "verdict over" : "verdict"} role="status">
        {over.length
          ? `Over your limits from ${showTime(over[0].time)}.`
          : unknown
            ? "Nothing over your limits in the forecast there is. Parts are missing."
            : "Within your limits all the way."}
      </p>
      <p>
        {wind && `Strongest wind ${Math.round(wind.wind)} kn. `}
        {sea && `Highest waves ${sea.sea.toFixed(1)} m.`}
      </p>
      {windFailed && <p role="alert">The wind forecast isn't available right now.</p>}
      {seaFailed && <p role="alert">The wave forecast isn't available right now.</p>}
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Wind (gusts)</th>
            <th>Waves</th>
          </tr>
        </thead>
        <tbody>
          {stops.map((stop) => (
            <tr key={stop.time}>
              <td>{showTime(stop.time)}</td>
              <td className={tooWindy(stop) ? "over" : ""}>
                {stop.wind === null ? (
                  "–"
                ) : (
                  <>
                    <svg
                      viewBox="0 0 24 24"
                      width="18"
                      height="18"
                      style={{ transform: `rotate(${stop.from + 180}deg)` }}
                      aria-hidden="true"
                    >
                      <path d="M12 2 18 11H13.5V22h-3V11H6z" fill="currentColor" />
                    </svg>
                    {Math.round(stop.wind)} ({Math.round(stop.gust)}) kn
                    <small>{side(stop.from, stop.course)}</small>
                  </>
                )}
              </td>
              <td className={tooRough(stop) ? "over" : ""}>
                {stop.sea === null ? "–" : `${stop.sea.toFixed(1)} m`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">Arrows show where the wind blows to. Marked numbers are over your limits.</p>
    </>
  );
}
