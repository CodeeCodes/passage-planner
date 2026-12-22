import React, { useEffect, useMemo, useRef, useState } from "react";
import Chart from "./chart";
import { DAYS, getForecast, stopsOf } from "./forecast";
import { legsOf, showCourse, showHours, showPosition, showTime, totalOf } from "./nav";
import {
  BOAT,
  EXAMPLES,
  freshen,
  fromHash,
  newId,
  toGpx,
  toHash,
  tomorrow,
  useStored,
} from "./plans";
import Weather from "./weather";

const shared = () => {
  const plan = fromHash(window.location.hash);
  if (plan) window.history.replaceState(null, "", window.location.pathname);
  return plan;
};
const start = (plan) => ({ id: newId(), depart: tomorrow(), ...plan });

export default function App() {
  const [opened] = useState(shared);
  const [plan, setPlan] = useStored("passage-plan", start(EXAMPLES[0]));
  const [saved, setSaved] = useStored("passage-saved", []);
  const [boat, setBoat] = useStored("passage-boat", BOAT);
  const [adding, setAdding] = useState(false);
  const [land, setLand] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [message, setMessage] = useState("");
  const [fitKey, setFitKey] = useState(0);
  const topRef = useRef(null);
  const headRef = useRef(null);

  useEffect(() => {
    setPlan((old) => (opened ? start(opened) : { ...old, depart: freshen(old.depart) }));
    setFitKey((key) => key + 1);
  }, [opened, setPlan]);

  const { points } = plan;
  const change = (part) => {
    setPlan({ ...plan, ...part });
    setMessage("");
  };
  const open = (next) => {
    setPlan({ ...next, depart: freshen(next.depart) });
    setAdding(next.points.length < 2);
    setFitKey(fitKey + 1);
    // The words scroll by themselves on a wide screen, and the page on a phone
    headRef.current?.scrollIntoView?.({ block: "center" });
    topRef.current?.scrollIntoView?.();
    setMessage("");
  };

  const legs = useMemo(() => legsOf(points), [points]);
  const total = totalOf(legs);
  const speed = boat.speed > 0 ? boat.speed : NaN;
  const hours = total / speed;
  const depart = Date.parse(plan.depart);
  const arrive = depart + hours * 3600000;
  const fuel = hours * boat.burn;
  const ready = points.length > 1 && Number.isFinite(arrive);

  // Asks for the weather once the plan has been still for a moment
  useEffect(() => {
    setForecast(null);
    if (!ready || depart > Date.now() + DAYS * 86400000) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const stops = stopsOf(points, legs, total, speed, depart);
      const answer = await getForecast(stops, controller.signal);
      if (!controller.signal.aborted) setForecast(answer);
    }, 700);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [points, legs, total, speed, depart, ready]);

  const save = () => {
    setSaved([plan, ...saved.filter(({ id }) => id !== plan.id)]);
    setMessage("Saved on this device");
  };
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${toHash(plan)}`;
    try {
      if (navigator.share) await navigator.share({ title: plan.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("Link copied");
      }
    } catch (error) {
      if (error.name === "AbortError") return;
      console.error(error);
      setMessage("Sharing didn't work here");
    }
  };
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([toGpx(plan)], { type: "application/gpx+xml" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${plan.name.replace(/[^\p{L}\p{N}]+/gu, "_") || "passage"}.gpx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const setting = (name, label, unit, max) => (
    <label>
      {label}
      <span>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          max={max}
          step="any"
          value={boat[name]}
          onChange={(event) =>
            setBoat({
              ...boat,
              [name]: event.target.value === "" ? "" : Number(event.target.value),
            })
          }
        />
        {unit}
      </span>
    </label>
  );

  return (
    <div className="app" ref={topRef}>
      <div className="map">
        <Chart
          points={points}
          stops={forecast?.stops || []}
          adding={adding}
          fitKey={fitKey}
          onAdd={(point) => change({ points: [...points, point] })}
          onMove={(moved, point) =>
            change({ points: points.map((old, i) => (i === moved ? point : old)) })
          }
          onLand={setLand}
        />
        <div className="tools">
          <button aria-pressed={adding} onClick={() => setAdding(!adding)}>
            {adding ? "Done adding" : "Add waypoints"}
          </button>
          {adding && points.length > 0 && (
            <button onClick={() => change({ points: points.slice(0, -1) })}>Undo</button>
          )}
        </div>
      </div>

      <main>
        <h1 ref={headRef}>Passage Planner</h1>
        <p className="warning">For planning practice only. Not for navigation.</p>

        <label className="title">
          Passage
          <input
            value={plan.name}
            maxLength="60"
            onChange={(event) => change({ name: event.target.value })}
          />
        </label>

        {points.length < 2 ? (
          <p>
            Tap the chart to place your first waypoint, then the next ones. You can
            drag them afterwards.
          </p>
        ) : (
          <dl className="results">
            <div>
              <dt>Distance</dt>
              <dd>{total.toFixed(1)} NM</dd>
            </div>
            <div>
              <dt>Under way</dt>
              <dd>{ready ? showHours(hours) : "–"}</dd>
            </div>
            <div>
              <dt>Arrive</dt>
              <dd>{ready ? showTime(arrive) : "–"}</dd>
            </div>
            <div>
              <dt>Fuel with reserve</dt>
              <dd>
                {ready
                  ? `${Math.ceil(fuel * (1 + boat.reserve / 100)).toLocaleString("en-US")} L`
                  : "–"}
              </dd>
            </div>
          </dl>
        )}
        {land.length > 0 && (
          <p className="alert" role="alert">
            {land.length === 1 ? "Leg" : "Legs"}{" "}
            {land.map((leg) => `${leg + 1} to ${leg + 2}`).join(", ")}{" "}
            {land.length === 1 ? "crosses" : "cross"} land. Drag a waypoint or add more.
          </p>
        )}

        <div className="settings">
          <label className="wide">
            Depart (your local time)
            <input
              type="datetime-local"
              value={plan.depart}
              onChange={(event) => change({ depart: event.target.value })}
            />
          </label>
          {setting("speed", "Speed", "kn", 60)}
          {setting("burn", "Fuel use", "L/h", 5000)}
          {setting("reserve", "Reserve", "%", 200)}
        </div>

        <div className="actions">
          <button onClick={save} disabled={points.length < 2}>
            Save
          </button>
          <button onClick={share} disabled={points.length < 2}>
            Share
          </button>
          <button onClick={download} disabled={points.length < 2}>
            GPX file
          </button>
          <span role="status">{message}</span>
        </div>

        <section>
          <h2>Weather on the way</h2>
          <div className="settings">
            {setting("maxWind", "My wind limit", "kn", 100)}
            {setting("maxSea", "My wave limit", "m", 20)}
          </div>
          <Weather forecast={forecast} ready={ready} depart={depart} boat={boat} />
        </section>

        {points.length > 0 && (
          <section>
            <h2>Waypoints</h2>
            <ol className="waypoints">
              {points.map((point, i) => (
                <li key={`${i}-${point}`}>
                  {i > 0 && (
                    <p className="leg">
                      Steer {showCourse(legs[i - 1].course)} true for{" "}
                      {legs[i - 1].nm.toFixed(1)} NM
                    </p>
                  )}
                  <b>{i + 1}</b>
                  <span>{showPosition(point)}</span>
                  <button
                    className="quiet"
                    aria-label={`Remove waypoint ${i + 1}`}
                    onClick={() => change({ points: points.filter((_, k) => k !== i) })}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section>
          <h2>Passages</h2>
          <ul className="plans">
            <li>
              <button
                className="open"
                onClick={() => open(start({ name: "New passage", points: [] }))}
              >
                Start a new passage
              </button>
            </li>
            {saved.map((other) => (
              <li key={other.id}>
                <button className="open" onClick={() => open(other)}>
                  {other.name || "No name"}
                </button>
                <button
                  className="quiet"
                  aria-label={`Delete ${other.name}`}
                  onClick={() =>
                    window.confirm(`Delete ${other.name}?`) &&
                    setSaved(saved.filter(({ id }) => id !== other.id))
                  }
                >
                  Delete
                </button>
              </li>
            ))}
            {EXAMPLES.map((example) => (
              <li key={example.name}>
                <button className="open" onClick={() => open(start(example))}>
                  {example.name}
                </button>
                <span>Example</span>
              </li>
            ))}
          </ul>
        </section>

        <footer>
          <p>
            Not checked: depth, rocks, tides, currents, traffic and local rules. The
            warning for land can miss small islands when zoomed out. Use official
            charts to go to sea.
          </p>
          <p>
            Plans stay on this device. Weather from{" "}
            <a href="https://open-meteo.com/">Open-Meteo</a>. Made by{" "}
            <a href="https://codeecodes.github.io/portfolio_2022/">Codee J Palmer</a>,
            former yacht captain, now in yacht management.
          </p>
        </footer>
      </main>
    </div>
  );
}
