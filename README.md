# Passage Planner

Plan a sea passage by tapping waypoints on a chart. It works out the distance,
true courses, arrival time and fuel, shows the wind and waves along the way, and
compares them with your own limits.

**For planning practice only. Not for navigation.** It doesn't know about depth,
rocks, tides, currents, traffic or local rules.

- Legs are rhumb lines, so each one is a single steady course
- Legs that cross land are pointed out
- Passages can be saved on your device, shared as a link, or downloaded as a GPX
  route for a chart plotter

Built with React, Vite and [MapLibre](https://maplibre.org). The chart comes from
[OpenFreeMap](https://openfreemap.org) and [OpenSeaMap](https://www.openseamap.org),
and the forecast from [Open-Meteo](https://open-meteo.com). None of them need a key.

You need Node 24, or 22.22.2 and up.

```
npm install
npm start
```

`npm test` runs the tests. Every push to `main` is tested and published to GitHub
Pages.
