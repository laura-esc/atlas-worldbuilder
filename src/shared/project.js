// What a project is made of, and the pure helpers that work on one.
// A project object is exactly what gets saved to the .world.json file.

export const COLORS = ["#c0392b", "#2471a3", "#1e8449", "#b9770e", "#7d3c98", "#117a65"];
export const EVENT_COLOR = "#7d3c98";
export const ICONS = { circle: "● Circle", star: "✦ Four-point star", triangle: "▲ Triangle" };
export const ACTS = ["I", "II", "III"];
export const SINGULAR = { countries: "country", locations: "location", events: "event" };
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function checkProject(p) {
  if (p && p.cities && !p.locations) {  // projects saved before the rename
    p.locations = p.cities;
    delete p.cities;
  }
  const isEntry = (e) => e && typeof e.name === "string" && typeof e.description === "string";
  const ok = p && p.version === 1 && typeof p.name === "string"
    && p.map && p.map.width > 0 && p.map.height > 0
    && /^data:image\/(png|jpeg|webp);base64,/.test(p.map.image)
    && ["countries", "locations", "events"].every((k) => Array.isArray(p[k]) && p[k].every(isEntry))
    && p.countries.every((c) => Array.isArray(c.borders) && c.borders.every(Array.isArray));
  if (!ok) throw new Error("That file isn't a Map Studio project.");
  return p;
}

// Fills in what older projects lack: ids, colours, acts, and the "locations" name
export function normalizeProject(project) {
  const world = { ...project };
  world.locations = (world.locations ?? world.cities ?? []).map((place) => ({ ...place, id: place.id ?? newId() }));
  delete world.cities;
  world.events = world.events.map((happening) =>
    ({ ...happening, id: happening.id ?? newId(), color: happening.color ?? EVENT_COLOR, act: happening.act ?? "I" }));
  world.countries = world.countries.map((country, i) =>
    ({ ...country, id: country.id ?? newId(), color: country.color ?? COLORS[i % COLORS.length] }));  // older projects keep their colours
  return world;
}

// Colour of the country with this id (grey if the place has none)
export const countryColor = (world, id) => world.countries.find((c) => c.id === id)?.color ?? "#999999";

export const placeOf = (world, happening) => world.locations.find((p) => p.id === happening.locationId);

// Is the point inside the polygon? (ray casting)
export function inside([x, y], polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) result = !result;
  }
  return result;
}

// Borders and positions stretched to a map of another size
export function scaleEverything(world, fx, fy) {
  const point = ([x, y]) => [Math.round(x * fx), Math.round(y * fy)];
  return {
    ...world,
    countries: world.countries.map((country) =>
      ({ ...country, borders: country.borders.map((shape) => shape.map(point)) })),
    locations: world.locations.map((place) => {
      if (typeof place.x !== "number") return place;
      const [x, y] = point([place.x, place.y]);
      return { ...place, x, y };
    }),
  };
}

export function downloadProject(world) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: "application/json" }));
  const safeName = world.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "world";
  link.download = `${safeName}.world.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
