const $ = (id) => document.getElementById(id);
const COLORS = ["#c0392b", "#2471a3", "#1e8449", "#b9770e", "#7d3c98", "#117a65"];
const SINGULAR = { countries: "country", locations: "location", events: "event" };

let world = null;     // the open project (exactly what gets saved)
let tab = "countries";
let mode = null;      // { type: "border", item, points } or { type: "place", item }
let zoom = 1;
let dirty = false;    // unsaved changes?
let openItem = null;  // the one country or place whose details are showing

// Keeps a working copy in the browser, so reloading the page loses nothing
let timer;
function remember() {
  clearTimeout(timer);
  return storeSession({ project: world, dirty }).catch(console.error);
}
function markDirty() {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(remember, 300);
}

// The world's name goes in the heading and in the browser tab
function showWorldName() {
  $("world-name").textContent = world.name;
  document.title = `${world.name} · Atlas Worldtracker`;
}

const EVENT_COLOR = "#7d3c98";
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Colour of the country with this id (grey if the place has none)
function countryColor(id) {
  return world.countries.find((c) => c.id === id)?.color ?? "#999999";
}

function countrySelect(selectedId) {
  const select = element("select", {},
    ...world.countries.map((c) => element("option", { value: c.id, textContent: c.name || "Unnamed country" })));
  select.value = selectedId ?? "";  // shows blank if the place has no country
  return select;
}

const ICONS = { circle: "● Circle", star: "✦ Four-point star", triangle: "▲ Triangle" };

function iconSelect(selected) {
  const select = element("select", {},
    ...Object.entries(ICONS).map(([value, textContent]) => element("option", { value, textContent })));
  select.value = Object.hasOwn(ICONS, selected) ? selected : "circle";
  return select;
}

// The shape that marks a location on the map; "unit" keeps it the same size at any zoom
function marker(place, unit) {
  const { x, y } = place;
  const path = (points) => svg("path", { class: "marker",
    d: "M" + points.map(([dx, dy]) => `${x + dx * unit} ${y + dy * unit}`).join("L") + "Z" });
  if (place.icon === "star") {
    return path([[0, -8], [2, -2], [8, 0], [2, 2], [0, 8], [-2, 2], [-8, 0], [-2, -2]]);
  }
  if (place.icon === "triangle") return path([[0, -7], [6.5, 5], [-6.5, 5]]);
  return svg("circle", { cx: x, cy: y, r: 5 * unit });
}

// Pop-up for a new location's country and icon; resolves to both, or null if cancelled
function askCountry() {
  return new Promise((resolve) => {
    const select = countrySelect(world.countries[0].id);
    const icon = iconSelect("circle");
    const cancel = element("button", { type: "button", className: "secondary", textContent: "Cancel" });
    const form = element("form", { method: "dialog" },
      element("h2", { textContent: "New location" }),
      element("label", {}, "Which country does it belong to?", select),
      element("label", {}, "Map icon", icon),
      element("div", { className: "row" }, element("button", { value: "ok", textContent: "Create" }), cancel));
    const dialog = element("dialog", {}, form);
    cancel.onclick = () => dialog.close();
    dialog.onclose = () => {
      resolve(dialog.returnValue === "ok" ? { countryId: select.value, icon: icon.value } : null);
      dialog.remove();
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

function openEditor(project, unsaved) {
  world = project;
  world.locations ??= world.cities ?? [];  // projects from before the rename
  delete world.cities;
  for (const place of world.locations) place.id ??= newId();
  for (const happening of world.events) {
    happening.color ??= EVENT_COLOR;
    happening.act ??= "I";
  }
  world.countries.forEach((country, i) => {
    country.id ??= newId();
    country.color ??= COLORS[i % COLORS.length];  // older projects keep their colours
  });
  mode = null;
  zoom = 1;
  tab = "countries";
  dirty = unsaved;
  showWorldName();
  $("map-image").src = world.map.image;
  $("overlay").setAttribute("viewBox", `0 0 ${world.map.width} ${world.map.height}`);
  $("editor").hidden = false;
  applyZoom();
  renderList();
}

// ---------- saving and leaving ----------

$("save-button").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: "application/json" }));
  const safeName = world.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "world";
  link.download = `${safeName}.world.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  dirty = false;
  remember();
};

$("home-button").onclick = () => { location.href = "index.html"; };

window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});

// ---------- changing the map image ----------

// Ask what to do with borders and positions when the new image has another size
function askResize(oldMap, size) {
  return new Promise((resolve) => {
    const choose = (answer) => { dialog.close(answer); };
    const button = (textContent, answer, className = "") =>
      element("button", { type: "button", textContent, className, onclick: () => choose(answer) });
    const dialog = element("dialog", {},
      element("h2", { textContent: "Different size" }),
      element("p", { textContent: `The new map is ${size.width} × ${size.height} px and the current one is ` +
        `${oldMap.width} × ${oldMap.height} px. Borders and locations are stored as pixel positions, so what should happen to them?` }),
      element("div", { className: "stack" },
        button("Scale them to the new size", "scale"),
        button("Keep their pixel positions", "keep", "secondary"),
        button("Cancel", "cancel", "secondary")));
    dialog.onclose = () => { resolve(dialog.returnValue === "scale" || dialog.returnValue === "keep" ? dialog.returnValue : null); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
  });
}

function scaleEverything(fx, fy) {
  const point = ([x, y]) => [Math.round(x * fx), Math.round(y * fy)];
  for (const country of world.countries) country.borders = country.borders.map((shape) => shape.map(point));
  for (const place of world.locations) {
    if (typeof place.x !== "number") continue;
    [place.x, place.y] = point([place.x, place.y]);
  }
}

// A warning before picking a new map; agreeing opens the file picker
$("map-button").onclick = () => {
  const agree = element("button", { type: "button", textContent: "I understand" });
  const cancel = element("button", { type: "button", className: "secondary", textContent: "Cancel" });
  const dialog = element("dialog", {},
    element("h2", { textContent: "Warning!" }),
    element("p", { textContent: "If the new map image is a different size, the locations and borders might not line up properly." }),
    element("div", { className: "row spread" }, agree, cancel));
  agree.onclick = () => { dialog.close(); $("map-input").click(); };  // still inside the click, so the picker may open
  cancel.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
};
$("map-input").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";  // lets you pick the same file again
  if (!file) return;
  try {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      throw new Error("The map must be a PNG, JPG or WEBP image.");
    }
    const image = await readAsDataURL(file);
    const size = await imageSize(image);
    const old = world.map;
    if (size.width !== old.width || size.height !== old.height) {
      const answer = await askResize(old, size);
      if (!answer) return;
      if (answer === "scale") scaleEverything(size.width / old.width, size.height / old.height);
    }  // same size: borders and positions stay exactly where they are
    setMode(null);
    world.map = { ...size, image };
    $("map-image").src = image;
    $("overlay").setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
    await $("map-image").decode().catch(() => {});  // wait for the new shape before centring
    markDirty();
    renderList();
    if (!openItem) showWholeMap();
    else if (world.countries.includes(openItem)) focusCountry(openItem);
    else if (world.locations.includes(openItem)) focusPlace(openItem);
    else focusEvent(openItem);
  } catch (error) {
    alert(error.message);
  }
};

$("rename-button").onclick = () => {
  const input = element("input", { value: world.name, maxLength: 100, required: true });
  const cancel = element("button", { type: "button", className: "secondary", textContent: "Cancel" });
  const dialog = element("dialog", {});
  const form = element("form", {},
    element("h2", { textContent: "Rename world" }),
    element("label", {}, "World name", input),
    element("div", { className: "row" }, element("button", { textContent: "Save name" }), cancel));
  form.onsubmit = (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (name && name !== world.name) {
      world.name = name;
      showWorldName();
      markDirty();
    }
    dialog.close();
  };
  cancel.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
};

// ---------- side panel ----------

function element(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Pop-up for changing a country: name, description, borders, delete
function editCountry(country) {
  setMode(null);
  const name = element("input", { value: country.name, maxLength: 100 });
  name.oninput = () => { country.name = name.value; markDirty(); drawMap(); };
  const description = element("textarea", { value: country.description, rows: 5 });
  description.oninput = () => { country.description = description.value; markDirty(); };

  const color = element("input", { type: "color", value: country.color });
  color.oninput = () => { country.color = color.value; markDirty(); drawMap(); };

  const dialog = element("dialog", {});
  const button = (textContent, onclick, className = "secondary") =>
    element("button", { type: "button", textContent, onclick, className });

  const borders = element("div", { className: "row" },
    button("Draw borders", () => { dialog.close(); setMode({ type: "border", item: country, points: [] }); }));
  if (country.borders.length) {
    const clear = button("Clear borders", () => {
      if (!confirm("Remove this country's borders?")) return;
      country.borders = []; markDirty(); drawMap(); clear.remove();
    });
    borders.append(clear);
  }

  const remove = button("Delete country", () => {
    if (!confirm(`Delete "${country.name || "this country"}"?`)) return;
    world.countries.splice(world.countries.indexOf(country), 1);
    openItem = null; markDirty(); dialog.close();
  });

  dialog.append(
    element("h2", { textContent: "Edit country" }),
    element("label", {}, "Name", name),
    element("label", {}, "Colour", color),
    element("label", {}, "Description", description),
    borders,
    element("div", { className: "row spread" }, remove, button("Done", () => dialog.close(), "")));
  dialog.onclose = () => { dialog.remove(); renderList(); };
  document.body.append(dialog);
  dialog.showModal();
}

// Clicking anywhere on a card does what clicking its name does, unless the click
// landed on another control inside it, or the user was selecting text
function clickable(card, title) {
  card.onclick = (event) => {
    if (event.target.closest("button, a, input, select, textarea, label")) return;
    if (window.getSelection()?.toString()) return;
    title.onclick(event);  // the real mouse event, so the handler knows it was not the keyboard
  };
  return card;
}

// A country in the toolbar: just its name, or its description and locations when open
function countryCard(country) {
  const open = country === openItem;
  const title = element("button", { type: "button", className: "title",
    textContent: country.name || "Unnamed country",
    onclick: (event) => {
      openItem = open ? null : country;
      setMode(null);
      renderList();
      // keep keyboard focus on the rebuilt name; a mouse click gets no focus ring
      if (!event.detail) cardOf.get(country).querySelector(".title").focus();
      if (open) showWholeMap();
      else focusCountry(country);
    } });
  title.setAttribute("aria-expanded", open);

  const header = element("div", { className: "card-header" });
  const card = element("div", { className: "card" }, header);
  card.style.borderLeft = `6px solid ${countryColor(country.id)}`;

  if (open) {
    const edit = element("button", { type: "button", className: "edit", textContent: "✎",
      title: "Edit country", onclick: () => editCountry(country) });
    edit.setAttribute("aria-label", "Edit country");
    header.append(edit);

    const locations = world.locations.filter((place) => place.countryId === country.id);
    card.append(
      element("p", { className: country.description ? "description" : "empty",
        textContent: country.description || "No description yet." }),
      element("h3", { textContent: "Locations" }),
      locations.length
        ? element("ul", {}, ...locations.map((place) => element("li", {},
            element("button", { type: "button", className: "link", textContent: place.name || "Unnamed location",
              onclick: () => { tab = "locations"; openItem = place; setMode(null); renderList(); focusPlace(place); } }))))
        : element("p", { className: "empty", textContent: "No locations yet." }));
  }
  header.append(title);
  return clickable(card, title);
}

// Pop-up for changing a place: name, country, description, position, delete
function editPlace(place) {
  setMode(null);
  const name = element("input", { value: place.name, maxLength: 100 });
  name.oninput = () => { place.name = name.value; markDirty(); drawMap(); };
  const country = countrySelect(place.countryId);
  country.onchange = () => { place.countryId = country.value; markDirty(); };
  const description = element("textarea", { value: place.description, rows: 5 });
  description.oninput = () => { place.description = description.value; markDirty(); };

  const icon = iconSelect(place.icon);
  icon.onchange = () => { place.icon = icon.value; markDirty(); drawMap(); };

  const dialog = element("dialog", {});
  const button = (textContent, onclick, className = "secondary") =>
    element("button", { type: "button", textContent, onclick, className });

  const position = button(typeof place.x === "number" ? "Change position" : "Place on map",
    () => { dialog.close(); setMode({ type: "place", item: place }); });
  const remove = button("Delete location", () => {
    if (!confirm(`Delete "${place.name || "this location"}"?`)) return;
    world.locations.splice(world.locations.indexOf(place), 1);
    openItem = null; markDirty(); dialog.close();
  });

  dialog.append(
    element("h2", { textContent: "Edit location" }),
    element("label", {}, "Name", name),
    element("label", {}, "Country", country),
    element("label", {}, "Map icon", icon),
    element("label", {}, "Description", description),
    element("div", { className: "row" }, position),
    element("div", { className: "row spread" }, remove, button("Done", () => dialog.close(), "")));
  dialog.onclose = () => {
    dialog.remove();
    renderList();
    if (openItem === place) focusPlace(place);
    else showWholeMap();  // the place was deleted
  };
  document.body.append(dialog);
  dialog.showModal();
}

// A place in the toolbar: just its name, or its description when open
function placeCard(place) {
  const open = place === openItem;
  const title = element("button", { type: "button", className: "title",
    textContent: place.name || "Unnamed location",
    onclick: (event) => {
      openItem = open ? null : place;
      setMode(null);
      renderList();
      if (!event.detail) cardOf.get(place).querySelector(".title").focus();
      if (open) showWholeMap();
      else focusPlace(place);
    } });
  title.setAttribute("aria-expanded", open);

  const header = element("div", { className: "card-header" }, title);
  const card = element("div", { className: "card" }, header);
  card.style.borderLeft = `6px solid ${countryColor(place.countryId)}`;

  if (open) {
    const edit = element("button", { type: "button", className: "edit", textContent: "✎",
      title: "Edit location", onclick: () => editPlace(place) });
    edit.setAttribute("aria-label", "Edit location");
    header.append(edit);
    card.append(element("p", { className: place.description ? "description" : "empty",
      textContent: place.description || "No description yet." }));

    const events = world.events.filter((happening) => happening.locationId === place.id);
    card.append(
      element("h3", { textContent: "Events" }),
      events.length
        ? element("ul", {}, ...events.map((happening) => element("li", {},
            element("button", { type: "button", className: "link", textContent: happening.name || "Unnamed event",
              onclick: () => { tab = "events"; openItem = happening; setMode(null); renderList(); focusEvent(happening); } }))))
        : element("p", { className: "empty", textContent: "No events yet." }));
  }
  return clickable(card, title);
}

const placeOf = (happening) => world.locations.find((p) => p.id === happening.locationId);

// The location being looked at: the open one, or the open event's
function viewedPlace() {
  if (world.locations.includes(openItem)) return openItem;
  if (world.events.includes(openItem)) return placeOf(openItem);
}

// Pop-up for changing an event: name, location, colour, description, delete
function editEvent(happening) {
  setMode(null);
  const name = element("input", { value: happening.name, maxLength: 100 });
  name.oninput = () => { happening.name = name.value; markDirty(); };
  const place = element("select", {},
    element("option", { value: "", textContent: "No location" }),
    ...world.locations.map((p) => element("option", { value: p.id, textContent: p.name || "Unnamed location" })));
  place.value = placeOf(happening)?.id ?? "";
  place.onchange = () => { happening.locationId = place.value; markDirty(); };
  const color = element("input", { type: "color", value: happening.color });
  color.oninput = () => { happening.color = color.value; markDirty(); };
  const act = element("select", {},
    ...["I", "II", "III"].map((value) => element("option", { value, textContent: `Act ${value}` })));
  act.value = happening.act;
  act.onchange = () => { happening.act = act.value; markDirty(); };
  const description = element("textarea", { value: happening.description, rows: 5 });
  description.oninput = () => { happening.description = description.value; markDirty(); };

  const dialog = element("dialog", {});
  const button = (textContent, onclick, className = "secondary") =>
    element("button", { type: "button", textContent, onclick, className });
  const remove = button("Delete event", () => {
    if (!confirm(`Delete "${happening.name || "this event"}"?`)) return;
    world.events.splice(world.events.indexOf(happening), 1);
    openItem = null; markDirty(); dialog.close();
  });

  dialog.append(
    element("h2", { textContent: "Edit event" }),
    element("label", {}, "Name", name),
    element("label", {}, "Location", place),
    element("label", {}, "Act", act),
    element("label", {}, "Colour", color),
    element("label", {}, "Description", description),
    element("div", { className: "row spread" }, remove, button("Done", () => dialog.close(), "")));
  dialog.onclose = () => {
    dialog.remove();
    renderList();
    if (openItem === happening) focusEvent(happening);
    else showWholeMap();  // the event was deleted
  };
  document.body.append(dialog);
  dialog.showModal();
}

// An event in the toolbar: just its name, or its location and description when open
function eventCard(happening) {
  const open = happening === openItem;
  const title = element("button", { type: "button", className: "title",
    textContent: happening.name || "Unnamed event",
    onclick: (event) => {
      openItem = open ? null : happening;
      setMode(null);
      renderList();
      if (!event.detail) cardOf.get(happening).querySelector(".title").focus();
      if (open) showWholeMap();
      else focusEvent(happening);
    } });
  title.setAttribute("aria-expanded", open);

  const header = element("div", { className: "card-header" }, title);
  const card = element("div", { className: "card" }, header);
  card.style.borderLeft = `6px solid ${happening.color}`;

  if (open) {
    const edit = element("button", { type: "button", className: "edit", textContent: "✎",
      title: "Edit event", onclick: () => editEvent(happening) });
    edit.setAttribute("aria-label", "Edit event");
    header.append(edit);
    const place = placeOf(happening);
    card.append(
      element("p", {}, element("strong", { textContent: `Act ${happening.act}` })),
      element("p", { className: "empty",
        textContent: place ? `Location: ${place.name || "Unnamed location"}` : "No location yet." }),
      element("p", { className: happening.description ? "description" : "empty",
        textContent: happening.description || "No description yet." }));
  }
  return clickable(card, title);
}

function focusEvent(happening) {
  const place = placeOf(happening);
  if (place) focusPlace(place);
  else showWholeMap();
}

// ---------- sorting locations and events ----------

const SORTS = {
  locations: [["recent", "Most recent"], ["country", "Country"]],
  events: [["recent", "Most recent"], ["act", "Act"]],
};
const sortBy = { locations: "recent", events: "recent" };
const cardOf = new Map();  // item -> its card in the list (the list may not be in creation order)

// Items in the order they are listed. Newest first; "country" and "act" group them, newest first inside each group.
function sortedItems() {
  if (!SORTS[tab]) return world[tab];
  const items = [...world[tab]].reverse();
  const rank = {
    country: (item) => { const i = world.countries.findIndex((c) => c.id === item.countryId); return i < 0 ? Infinity : i; },
    act: (item) => ["I", "II", "III"].indexOf(item.act),
  }[sortBy[tab]];
  return rank ? items.sort((a, b) => rank(a) - rank(b)) : items;  // sort is stable
}

function setSortMenu(open) {
  $("sort-menu").hidden = !open;
  $("sort-button").setAttribute("aria-expanded", open);
}

$("sort-button").onclick = () => {
  if (!$("sort-menu").hidden) return setSortMenu(false);
  $("sort-menu").replaceChildren(
    element("h3", { textContent: "Sort by" }),
    ...SORTS[tab].map(([value, text]) => {
      const input = element("input", { type: "radio", name: "sort", value, checked: sortBy[tab] === value });
      input.onchange = () => { sortBy[tab] = value; renderList(); };
      return element("label", {}, input, text);
    }));
  setSortMenu(true);
};
document.addEventListener("click", (event) => {
  if (!$("sort-wrap").contains(event.target)) setSortMenu(false);
});
document.addEventListener("keydown", (event) => { if (event.key === "Escape") setSortMenu(false); });

function renderList() {
  for (const b of $("tabs").children) b.classList.toggle("active", b.dataset.tab === tab);
  $("add-button").textContent = `Add ${SINGULAR[tab]}`;
  $("sort-wrap").hidden = !SORTS[tab];
  setSortMenu(false);

  const card = { countries: countryCard, locations: placeCard, events: eventCard }[tab];
  cardOf.clear();
  $("list").replaceChildren(...sortedItems().map((item) => {
    const node = card(item);
    cardOf.set(item, node);
    return node;
  }));
  drawMap();
}

$("tabs").onclick = (event) => {
  if (!event.target.dataset.tab) return;
  tab = event.target.dataset.tab;
  openItem = null;
  setMode(null);
  renderList();
  showWholeMap();
};

$("add-button").onclick = async () => {
  const item = { name: "", description: "" };
  if (tab === "locations") {
    if (!world.countries.length) return alert("Add a country first, so the location can belong to it.");
    const choice = await askCountry();
    if (!choice) return;
    Object.assign(item, choice, { id: newId() });
    openItem = item;
    setMode(null);
  }
  if (tab === "countries") {
    item.id = newId();
    item.color = COLORS[world.countries.length % COLORS.length];
    item.borders = [];
    openItem = item;  // new countries start open, so you can fill them in
    setMode(null);
  }
  if (tab === "events") {
    item.color = EVENT_COLOR;
    item.act = "I";
    openItem = item;
    setMode(null);
  }
  world[tab].push(item);
  markDirty();
  renderList();
  if (tab === "countries") editCountry(item);  // fill in the new country right away
  else if (tab === "locations") editPlace(item);
  else editEvent(item);
};

// ---------- map ----------

function setMode(next) {
  mode = next;
  $("draw-bar").hidden = !mode;
  $("finish-button").hidden = $("undo-button").hidden = mode?.type !== "border";
  $("draw-hint").textContent = !mode ? ""
    : mode.type === "place" ? "Click the map to place the location."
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

  const active = viewedPlace();
  const viewedCountry = active?.countryId ?? openItem?.id;

  world.countries.forEach((country, i) => {
    const color = country.color;
    const group = svg("g", { class: "country" });
    group.onclick = (event) => {  // clicking a country opens it, like clicking its name in the list
      if (mode) return;      // while drawing, clicks add points instead
      event.stopPropagation();  // the map has zoomed by now, so the map's own click handler must not see this click
      tab = "countries";
      openItem = country;
      renderList();
      cardOf.get(country).scrollIntoView({ block: "nearest" });
      focusCountry(country);
    };
    for (const points of country.borders) {
      group.append(svg("polygon", { points: points.join(" "), fill: color, stroke: color }));
    }
    const first = country.borders[0];
    // names only show while the mouse is over a country, and not at all while something is open
    if (first && !openItem) {
      const average = (axis) => first.reduce((sum, p) => sum + p[axis], 0) / first.length;
      const name = label(average(0), average(1), country.name);
      name.classList.add("hover-label");
      group.append(name);
    }
    shapes.push(group);
  });

  for (const place of world.locations) {
    if (typeof place.x !== "number") continue;
    // names only show for the country being viewed (and for the open location itself)
    const named = place === active || Boolean(viewedCountry && place.countryId === viewedCountry);
    if ($("show-locations").checked || named) shapes.push(marker(place, unit));
    if ($("show-events").checked && world.events.some((e) => e.locationId === place.id)) {
      const size = 16 * unit;  // yellow square centred on the icon, covering it
      shapes.push(svg("rect", { class: "event-dot", x: place.x - size / 2, y: place.y - size / 2,
                                width: size, height: size }));
    }
    if (!named) continue;
    const text = label(place.x, place.y - 10 * unit, place.name);
    text.classList.add("place-label");
    text.onclick = (event) => {  // clicking a name opens the place, like clicking it in the list
      if (mode) return;         // while drawing, clicks add points instead
      event.stopPropagation();  // the map has zoomed by now, so the map's own click handler must not see this click
      tab = "locations";
      openItem = place;
      renderList();
      cardOf.get(place).scrollIntoView({ block: "nearest" });
      focusPlace(place);
    };
    shapes.push(text);
  }

  if (mode?.type === "border") {
    shapes.push(svg("polyline", { points: mode.points.join(" ") }));
    for (const [x, y] of mode.points) shapes.push(svg("circle", { cx: x, cy: y, r: 4 * unit }));
  }
  overlay.replaceChildren(...shapes);
}

// Is the point inside the polygon? (ray casting)
function inside([x, y], polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) result = !result;
  }
  return result;
}

$("overlay").onclick = (event) => {
  const box = $("overlay").getBoundingClientRect();
  const x = Math.round((event.clientX - box.left) / box.width * world.map.width);
  const y = Math.round((event.clientY - box.top) / box.height * world.map.height);
  if (!mode) {
    // clicking where no country has borders goes back to the normal view
    const onCountry = world.countries.some((c) => c.borders.some((p) => inside([x, y], p)));
    if (openItem && !onCountry) {
      openItem = null;
      renderList();
      showWholeMap();
    }
    return;
  }
  if (mode.type === "place") {
    Object.assign(mode.item, { x, y });
    markDirty();
    setMode(null);
  } else {
    mode.points.push([x, y]);
    drawMap();
  }
};

// Drag the map with the mouse to look around. Touch keeps the browser's own scrolling.
{
  const area = $("map-area");
  let drag = null;  // { x, y, left, top, moved } while the mouse button is down
  let swallowClick = false;

  area.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if (event.target.closest("button, input, label")) return;  // the draw bar's controls
    drag = { x: event.clientX, y: event.clientY, left: area.scrollLeft, top: area.scrollTop, moved: false };
  });
  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;  // still a click, not a drag
    drag.moved = true;
    document.body.classList.add("panning");
    area.scrollTo(drag.left - dx, drag.top - dy);
  });
  window.addEventListener("pointerup", () => {
    if (!drag) return;
    if (drag.moved) centered = null;  // the view is wherever the user left it
    swallowClick = drag.moved;        // the click that ends a drag must not open or place anything
    setTimeout(() => { swallowClick = false; }, 0);
    drag = null;
    document.body.classList.remove("panning");
  });
  area.addEventListener("click", (event) => {
    if (swallowClick) event.stopPropagation();
  }, true);
  area.addEventListener("dragstart", (event) => event.preventDefault());  // no ghost image while dragging
}

$("finish-button").onclick = () => {
  if (mode.points.length < 3) return alert("A shape needs at least 3 points.");
  mode.item.borders = [mode.points];  // the new shape replaces whatever was drawn before
  markDirty();
  setMode(null);
  renderList();
};
$("undo-button").onclick = () => { mode.points.pop(); drawMap(); };
$("cancel-button").onclick = () => setMode(null);

// The country's bounding box and the zoom at which it fills most of the view,
// or null when it has no borders yet
function countryView(country) {
  const points = country.borders.flat();
  if (!points.length) return null;

  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);

  const area = $("map-area");
  const width = area.clientWidth, height = area.clientHeight;
  const fit = width / world.map.width;  // screen pixels per image pixel at zoom 1
  const zoom = Math.max(0.5, Math.min(8,
    0.7 * width / (Math.max(right - left, 1) * fit),
    0.7 * height / (Math.max(bottom - top, 1) * fit)));
  return { zoom, x: (left + right) / 2, y: (top + bottom) / 2 };
}

// Zoom so the country fills most of the view, with its middle in the middle
function focusCountry(country) {
  const view = countryView(country);
  if (!view) return showWholeMap();  // nothing to zoom to yet
  zoom = view.zoom;
  centerOn(view.x, view.y);
}

// An open place sits in the middle, at the scale its country is viewed at.
// A place not yet put on the map shows its country instead.
function focusPlace(place) {
  const country = world.countries.find((c) => c.id === place.countryId);
  if (typeof place.x !== "number") return country ? focusCountry(country) : showWholeMap();
  const view = country && countryView(country);
  zoom = view ? view.zoom : Math.max(zoom, 1);
  centerOn(place.x, place.y);
}

// Apply the current zoom with image point (x, y) in the middle of the view
let centered = null;  // the image point last put in the middle, if any
function centerOn(x, y) {
  centered = { x, y };
  const area = $("map-area"), stage = $("stage");
  const width = area.clientWidth, height = area.clientHeight;
  applyZoom();

  // invisible space around the map, so countries near an edge can be centred too
  stage.style.borderWidth = `${height / 2}px ${width / 2}px`;
  const scale = stage.clientWidth / world.map.width;
  area.scrollTo(
    stage.clientLeft + x * scale - area.clientWidth / 2,
    stage.clientTop + y * scale - area.clientHeight / 2);
}

// Zoom in or out by a step, keeping whatever is in the middle of the view there
function zoomBy(factor) {
  const area = $("map-area"), stage = $("stage");
  let { x, y } = centered || {};
  if (!centered) {
    // work out which image point is currently in the middle
    const scale = stage.clientWidth / world.map.width;
    x = (area.scrollLeft + area.clientWidth / 2 - stage.clientLeft) / scale;
    y = (area.scrollTop + area.clientHeight / 2 - stage.clientTop) / scale;
  }
  zoom = Math.max(0.5, Math.min(8, zoom * factor));
  centerOn(x, y);
}
$("zoom-in").onclick = () => world && zoomBy(1.25);
$("zoom-out").onclick = () => world && zoomBy(1 / 1.25);

function showWholeMap() {
  zoom = 1;
  centered = null;
  applyZoom();
  $("map-area").scrollTo(0, 0);
}

function applyZoom() {
  $("stage").style.borderWidth = "0";
  $("stage").style.width = `${zoom * 100}%`;
  if (world) drawMap();
}
$("show-locations").onchange = $("show-events").onchange = drawMap;
$("map-image").onload = drawMap;
window.addEventListener("resize", () => world && drawMap());

// Drag the strip beside the sidebar to make it wider or narrower
{
  const aside = document.querySelector("aside"), handle = $("sidebar-handle");
  const saved = Number(localStorage.getItem("sidebarWidth"));
  if (saved) aside.style.width = `${saved}px`;

  let startX, startWidth;
  handle.onpointerdown = (event) => {
    startX = event.clientX;
    startWidth = aside.getBoundingClientRect().width;
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add("resizing");
  };
  handle.onpointermove = (event) => {
    if (startX === undefined) return;
    aside.style.width = `${startWidth + event.clientX - startX}px`;  // CSS min/max-width clamp it
    if (!world) return;
    if (centered) centerOn(centered.x, centered.y);  // keep the focused place in the middle
    else drawMap();
  };
  handle.onpointerup = handle.onpointercancel = () => {
    if (startX === undefined) return;
    startX = undefined;
    document.body.classList.remove("resizing");
    localStorage.setItem("sidebarWidth", Math.round(aside.getBoundingClientRect().width));
  };
}

// On page load, open whatever the home page handed over
loadSession().then((session) => {
  if (!session) return location.replace("index.html");
  openEditor(session.project, session.dirty);
});