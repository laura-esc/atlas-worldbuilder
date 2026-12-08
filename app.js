const $ = (id) => document.getElementById(id);
const COLORS = ["#c0392b", "#2471a3", "#1e8449", "#b9770e", "#7d3c98", "#117a65"];
const SINGULAR = { countries: "country", cities: "city", events: "event" };

let world = null;     // the open project (exactly what gets saved)
let tab = "countries";
let mode = null;      // { type: "border", item, points } or { type: "city", item }
let zoom = 1;
let dirty = false;    // unsaved changes?

// ---------- opening and creating ----------

function openEditor(project) {
  world = project;
  mode = null;
  zoom = 1;
  tab = "countries";
  dirty = false;
  $("world-name").value = world.name;
  $("map-image").src = world.map.image;
  $("overlay").setAttribute("viewBox", `0 0 ${world.map.width} ${world.map.height}`);
  $("home").hidden = true;
  $("editor").hidden = false;
  applyZoom();
  renderList();
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

function imageSize(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("That image could not be loaded."));
    img.src = src;
  });
}

$("new-button").onclick = () => {
  $("new-form").reset();
  $("new-error").textContent = "";
  $("new-dialog").showModal();
};
$("new-cancel").onclick = () => $("new-dialog").close();

$("new-form").onsubmit = async (event) => {
  event.preventDefault();
  const { worldName, map } = event.target.elements;
  try {
    const file = map.files[0];
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      throw new Error("The map must be a PNG, JPG or WEBP image.");
    }
    const image = await readAsDataURL(file);
    const size = await imageSize(image);
    $("new-dialog").close();
    openEditor({ version: 1, name: worldName.value.trim() || "Untitled",
                 map: { ...size, image }, countries: [], cities: [], events: [] });
    dirty = true;
  } catch (error) {
    $("new-error").textContent = error.message;
  }
};

function checkProject(p) {
  const isEntry = (e) => e && typeof e.name === "string" && typeof e.description === "string";
  const ok = p && p.version === 1 && typeof p.name === "string"
    && p.map && p.map.width > 0 && p.map.height > 0
    && /^data:image\/(png|jpeg|webp);base64,/.test(p.map.image)
    && ["countries", "cities", "events"].every((k) => Array.isArray(p[k]) && p[k].every(isEntry))
    && p.countries.every((c) => Array.isArray(c.borders) && c.borders.every(Array.isArray));
  if (!ok) throw new Error("That file isn't a Map Studio project.");
  return p;
}

$("open-button").onclick = () => $("open-input").click();
$("open-input").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";  // lets you pick the same file again
  if (!file) return;
  $("home-error").textContent = "";
  try {
    openEditor(checkProject(JSON.parse(await file.text())));
  } catch (error) {
    $("home-error").textContent = "Could not open: that file isn't a Map Studio project.";
  }
};

// ---------- saving and leaving ----------

$("save-button").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: "application/json" }));
  const safeName = world.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "world";
  link.download = `${safeName}.world.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  dirty = false;
};

$("home-button").onclick = () => {
  if (dirty && !confirm("You have unsaved changes. Leave anyway?")) return;
  dirty = false;
  $("editor").hidden = true;
  $("home").hidden = false;
};

window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});

$("world-name").oninput = (event) => { world.name = event.target.value; dirty = true; };

// ---------- side panel ----------

function element(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function renderList() {
  for (const b of $("tabs").children) b.classList.toggle("active", b.dataset.tab === tab);
  $("add-button").textContent = `Add ${SINGULAR[tab]}`;

  $("list").replaceChildren(...world[tab].map((item, index) => {
    const name = element("input", { value: item.name, placeholder: "Name", maxLength: 100 });
    name.oninput = () => { item.name = name.value; dirty = true; drawMap(); };

    const description = element("textarea", { value: item.description, placeholder: "Description", rows: 3 });
    description.oninput = () => { item.description = description.value; dirty = true; };

    const buttons = element("div", { className: "row" });
    if (tab === "countries") {
      buttons.append(element("button", { textContent: "Draw borders",
        onclick: () => setMode({ type: "border", item, points: [] }) }));
      if (item.borders.length) {
        buttons.append(element("button", { textContent: "Clear borders", className: "secondary",
          onclick: () => {
            if (!confirm("Remove this country's borders?")) return;
            item.borders = []; dirty = true; renderList();
          } }));
      }
    }
    if (tab === "cities") {
      buttons.append(element("button", { textContent: "Place on map",
        onclick: () => setMode({ type: "city", item }) }));
    }
    buttons.append(element("button", { textContent: "Delete", className: "secondary",
      onclick: () => {
        if (!confirm(`Delete "${item.name || "this entry"}"?`)) return;
        world[tab].splice(index, 1); dirty = true; setMode(null); renderList();
      } }));

    const card = element("div", { className: "card" }, name, description, buttons);
    if (tab === "countries") card.style.borderLeft = `6px solid ${COLORS[index % COLORS.length]}`;
    return card;
  }));
  drawMap();
}

$("tabs").onclick = (event) => {
  if (!event.target.dataset.tab) return;
  tab = event.target.dataset.tab;
  setMode(null);
  renderList();
};

$("add-button").onclick = () => {
  const item = { name: "", description: "" };
  if (tab === "countries") item.borders = [];
  world[tab].push(item);
  dirty = true;
  renderList();
  $("list").lastChild.querySelector("input").focus();
};

// ---------- map ----------

function setMode(next) {
  mode = next;
  $("draw-bar").hidden = !mode;
  $("finish-button").hidden = $("undo-button").hidden = mode?.type !== "border";
  $("draw-hint").textContent = !mode ? ""
    : mode.type === "city" ? "Click the map to place the city."
    : "Click the map to add points (at least 3).";
  $("overlay").classList.toggle("drawing", Boolean(mode));
  drawMap();
}

function svg(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

function drawMap() {
  const overlay = $("overlay");
  // image pixels per screen pixel, so dots and labels stay the same size on screen
  const unit = world.map.width / (overlay.getBoundingClientRect().width || world.map.width);
  const label = (x, y, text) =>
    svg("text", { transform: `translate(${x} ${y}) scale(${unit})`, "text-anchor": "middle" }, text);
  const shapes = [];

  world.countries.forEach((country, i) => {
    const color = COLORS[i % COLORS.length];
    for (const points of country.borders) {
      shapes.push(svg("polygon", { points: points.join(" "), fill: color, stroke: color }));
    }
    const first = country.borders[0];
    if (first) {
      const average = (axis) => first.reduce((sum, p) => sum + p[axis], 0) / first.length;
      shapes.push(label(average(0), average(1), country.name));
    }
  });

  for (const city of world.cities) {
    if (typeof city.x !== "number") continue;
    shapes.push(svg("circle", { cx: city.x, cy: city.y, r: 5 * unit }));
    shapes.push(label(city.x, city.y - 10 * unit, city.name));
  }

  if (mode?.type === "border") {
    shapes.push(svg("polyline", { points: mode.points.join(" ") }));
    for (const [x, y] of mode.points) shapes.push(svg("circle", { cx: x, cy: y, r: 4 * unit }));
  }
  overlay.replaceChildren(...shapes);
}

$("overlay").onclick = (event) => {
  if (!mode) return;
  const box = $("overlay").getBoundingClientRect();
  const x = Math.round((event.clientX - box.left) / box.width * world.map.width);
  const y = Math.round((event.clientY - box.top) / box.height * world.map.height);
  if (mode.type === "city") {
    Object.assign(mode.item, { x, y });
    dirty = true;
    setMode(null);
  } else {
    mode.points.push([x, y]);
    drawMap();
  }
};

$("finish-button").onclick = () => {
  if (mode.points.length < 3) return alert("A shape needs at least 3 points.");
  mode.item.borders.push(mode.points);
  dirty = true;
  setMode(null);
  renderList();
};
$("undo-button").onclick = () => { mode.points.pop(); drawMap(); };
$("cancel-button").onclick = () => setMode(null);

function applyZoom() {
  $("stage").style.width = `${zoom * 100}%`;
  if (world) drawMap();
}
$("zoom-in").onclick = () => { zoom = Math.min(zoom * 1.5, 8); applyZoom(); };
$("zoom-out").onclick = () => { zoom = Math.max(zoom / 1.5, 0.5); applyZoom(); };
$("map-image").onload = drawMap;
window.addEventListener("resize", () => world && drawMap());