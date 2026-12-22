import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "./App";
import { course, distance, positionAt, legsOf, showHours, showPosition, side } from "./nav";
import { fromHash, toGpx, toHash } from "./plans";

vi.mock("./chart", () => ({
  default: ({ adding, onAdd, points, onLand }) => (
    <>
      <button onClick={() => adding && onAdd([18 + points.length / 10, -34])}>chart</button>
      <button onClick={() => onLand([1])}>land</button>
    </>
  ),
}));

// Both services answer for each place, for 240 hours from now
let wind;
beforeEach(() => {
  wind = 12;
  localStorage.clear();
  window.location.hash = "";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(window, "confirm").mockReturnValue(true);
  globalThis.fetch = vi.fn(async (url) => {
    const { searchParams } = new URL(url);
    const now = Math.floor(Date.now() / 3600000) * 3600;
    const hourly = { time: Array.from({ length: 240 }, (_, i) => now + i * 3600) };
    const values = { wind_speed_10m: wind, wind_gusts_10m: wind + 6, wind_direction_10m: 180, wave_height: 1.24 };
    for (const field of searchParams.get("hourly").split(",")) {
      hourly[field] = hourly.time.map(() => values[field]);
    }
    return { ok: true, json: async () => searchParams.get("latitude").split(",").map(() => ({ hourly })) };
  });
});
afterEach(cleanup);

test("distances and courses are right, also across 180 degrees", () => {
  expect(distance([0, 0], [0, 1])).toBeCloseTo(60.04, 1);
  expect(distance([179.5, 0], [-179.5, 0])).toBeCloseTo(60.04, 1);
  expect(distance([0, 60], [1, 60])).toBeCloseTo(30.02, 1);
  expect(course([0, 0], [0, -1])).toBe(180);
  expect(course([179.5, 0], [-179.5, 0])).toBeCloseTo(90);
  // Lizard Point to Cape Cod. By hand: 180 + atan(1.1310 / 0.2126)
  expect(course([-5.2, 49.96], [-70, 41.5])).toBeCloseTo(259.4, 1);
});

test("positions, times and wind sides read well", () => {
  expect(showPosition([18.42, -33.9])).toBe("33°54.0′S 018°25.2′E");
  expect(showPosition([-0.99999, 59.99999])).toBe("60°00.0′N 001°00.0′W");
  expect(showHours(6.99999)).toBe("7 h 0 min");
  expect(showHours(26.5)).toBe("1 d 2 h 30 min");
  expect([side(350, 10), side(100, 10), side(190, 10)]).toEqual(["ahead", "on the side", "behind"]);
  const points = [[0, 0], [0, 1], [1, 1]];
  expect(positionAt(points, legsOf(points), 30).point[1]).toBeCloseTo(0.5, 2);
});

test("a passage survives being shared, and is written as GPX", () => {
  const plan = { name: "A & B <test>", points: [[18.4, -33.9], [17.9, -33.1]] };
  expect(fromHash(toHash(plan))).toEqual(plan);
  expect(fromHash("#route=1,2;x,y")).toBeNull();
  const file = new DOMParser().parseFromString(toGpx(plan), "application/xml");
  expect(file.querySelector("rte > name").textContent).toBe(plan.name);
  expect(file.querySelectorAll("rtept")).toHaveLength(2);
});

test("the weather is compared with the chosen limits", async () => {
  render(<App />);
  await screen.findByText("Within your limits all the way.", {}, { timeout: 3000 });
  fireEvent.change(screen.getByLabelText(/My wave limit/), { target: { value: "1" } });
  expect(screen.getByText(/Over your limits from/)).toBeTruthy();
});

test("waves are still shown when the wind service is down", async () => {
  const works = fetch.getMockImplementation();
  fetch.mockImplementation(async (url) => (url.includes("marine") ? works(url) : { ok: false, status: 429 }));
  render(<App />);
  await screen.findByText(/wind forecast isn't available/, {}, { timeout: 3000 });
  expect(screen.getByText(/Highest waves 1.2 m/)).toBeTruthy();
  expect(screen.queryByText(/Within your limits/)).toBeNull();
});

test("a new passage can be drawn, saved, reopened and deleted", () => {
  render(<App />);
  fireEvent.click(screen.getByText("Start a new passage"));
  fireEvent.click(screen.getByText("chart"));
  fireEvent.click(screen.getByText("chart"));
  fireEvent.change(screen.getByLabelText("Passage"), { target: { value: "False Bay" } });
  fireEvent.click(screen.getByText("land"));
  expect(screen.getByText(/Leg 2 to 3 crosses land/)).toBeTruthy();
  fireEvent.click(screen.getByText("Save"));
  fireEvent.click(screen.getByText("Antibes to Calvi"));
  cleanup();
  render(<App />);
  expect(screen.getByLabelText("Passage").value).toBe("Antibes to Calvi");
  fireEvent.click(screen.getByText("False Bay"));
  expect(screen.getByLabelText("Passage").value).toBe("False Bay");
  expect(screen.getByText("5.0 NM")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Delete False Bay"));
  expect(screen.queryByRole("button", { name: "False Bay" })).toBeNull();
});
