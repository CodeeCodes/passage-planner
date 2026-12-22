// Sums for a passage. Points are [longitude, latitude] and legs are rhumb lines:
// one steady course, which is a straight line on the chart.

const RAD = Math.PI / 180;
const EARTH_NM = 3440.065;

const mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));

// Differences between two points. The short way round, also across 180 degrees.
const steps = ([lon1, lat1], [lon2, lat2]) => {
  let dLon = (lon2 - lon1) * RAD;
  if (Math.abs(dLon) > Math.PI) dLon -= Math.sign(dLon) * 2 * Math.PI;
  return {
    dLon,
    dLat: (lat2 - lat1) * RAD,
    dMercator: mercator(lat2) - mercator(lat1),
  };
};

export const distance = (a, b) => {
  const { dLon, dLat, dMercator } = steps(a, b);
  const q = Math.abs(dMercator) > 1e-10 ? dLat / dMercator : Math.cos(a[1] * RAD);
  return Math.hypot(dLat, q * dLon) * EARTH_NM;
};

// True course in degrees, from 0 to 360
export const course = (a, b) => {
  const { dLon, dMercator } = steps(a, b);
  return ((Math.atan2(dLon, dMercator) / RAD) + 360) % 360;
};

// The point a part (0 to 1) of the way from a to b
export const between = (a, b, part) => {
  const { dLon, dLat, dMercator } = steps(a, b);
  const lat = a[1] + (dLat / RAD) * part;
  const east =
    Math.abs(dMercator) > 1e-10
      ? (mercator(lat) - mercator(a[1])) / dMercator
      : part;
  return [a[0] + (dLon / RAD) * east, lat];
};

export const legsOf = (points) =>
  points.slice(1).map((point, i) => ({
    nm: distance(points[i], point),
    course: course(points[i], point),
  }));

export const totalOf = (legs) => legs.reduce((sum, { nm }) => sum + nm, 0);

// Where the boat is after so many miles, and the course it is on
export const positionAt = (points, legs, miles) => {
  let left = miles;
  for (let i = 0; i < legs.length; i++) {
    const { nm, course } = legs[i];
    if (left <= nm || i === legs.length - 1) {
      return {
        point: between(points[i], points[i + 1], nm ? Math.min(1, left / nm) : 0),
        course,
      };
    }
    left -= nm;
  }
};

// Where something comes from, seen from the boat
export const side = (from, heading) => {
  const angle = Math.abs(((from - heading + 540) % 360) - 180);
  if (angle < 45) return "ahead";
  if (angle <= 135) return "on the side";
  return "behind";
};

const degrees = (value, width, plus, minus) => {
  const minutes = Math.round(Math.abs(value) * 600) / 10;
  const whole = Math.floor(minutes / 60);
  return `${String(whole).padStart(width, "0")}°${(minutes - whole * 60)
    .toFixed(1)
    .padStart(4, "0")}′${value < 0 ? minus : plus}`;
};
export const showPosition = ([lon, lat]) =>
  `${degrees(lat, 2, "N", "S")} ${degrees(((lon + 540) % 360) - 180, 3, "E", "W")}`;

export const showCourse = (value) =>
  `${String(Math.round(value) % 360).padStart(3, "0")}°`;

export const showHours = (hours) => {
  const minutes = Math.round(hours * 60);
  const days = Math.floor(minutes / 1440);
  const rest = `${Math.floor((minutes % 1440) / 60)} h ${minutes % 60} min`;
  return days ? `${days} d ${rest}` : rest;
};

export const showTime = (time) =>
  new Date(time).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
