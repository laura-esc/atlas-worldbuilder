import { useEffect, useRef, useState } from "react";
import { storeSession, readAsDataURL, imageSize } from "../shared/storage.js";
import { ACTS, COLORS, EVENT_COLOR, IMAGE_TYPES, SINGULAR, newId, inside, placeOf,
         scaleEverything, downloadProject } from "../shared/project.js";
import useMapView from "./useMapView.js";
import usePan from "./usePan.js";
import useSidebarResize from "./useSidebarResize.js";
import Overlay from "./Overlay.jsx";
import { CountryCard, PlaceCard, EventCard } from "./cards.jsx";
import { EditCountry, EditPlace, EditEvent, AskCountry, AskResize, MapWarning, Rename } from "./dialogs.jsx";

const TABS = [["countries", "Countries"], ["locations", "Locations"], ["events", "Events"]];
const EDIT = { countries: "editCountry", locations: "editPlace", events: "editEvent" };
const SORTS = {
  locations: [["recent", "Most recent"], ["country", "Country"]],
  events: [["recent", "Most recent"], ["act", "Act"]],
};

// Items in the order they are listed. Newest first; "country" and "act" group them, newest first inside each group.
function sortedItems(world, tab, sortBy) {
  if (!SORTS[tab]) return world[tab];
  const items = [...world[tab]].reverse();
  const rank = {
    country: (item) => { const i = world.countries.findIndex((c) => c.id === item.countryId); return i < 0 ? Infinity : i; },
    act: (item) => ACTS.indexOf(item.act),
  }[sortBy[tab]];
  return rank ? items.sort((a, b) => rank(a) - rank(b)) : items;  // sort is stable
}

export default function Editor({ project, unsaved }) {
  const [world, setWorld] = useState(project);  // the open project (exactly what gets saved)
  const [dirty, setDirty] = useState(unsaved);  // unsaved changes?
  const [tab, setTab] = useState("countries");
  const [open, setOpen] = useState(null);       // { kind, id }: the one item whose details are showing
  const [mode, setMode] = useState(null);       // { type: "border", id, points } or { type: "place", id }
  const [dialog, setDialog] = useState(null);   // which pop-up is showing, and for what
  const [sortBy, setSortBy] = useState({ locations: "recent", events: "recent" });
  const [sortOpen, setSortOpen] = useState(false);
  const [showLocations, setShowLocations] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [unit, setUnit] = useState(1);          // image pixels per screen pixel
  const [attention, setAttention] = useState(null);  // a card to scroll to or focus after the next render

  const areaRef = useRef(null), stageRef = useRef(null), overlayRef = useRef(null), imageRef = useRef(null);
  const listRef = useRef(null), asideRef = useRef(null), handleRef = useRef(null);
  const sortWrapRef = useRef(null), mapInputRef = useRef(null);

  // the latest state, for code that runs outside a render
  const worldRef = useRef(world); worldRef.current = world;
  const dirtyRef = useRef(dirty); dirtyRef.current = dirty;
  const openRef = useRef(open); openRef.current = open;

  const view = useMapView({ areaRef, stageRef, worldRef });
  usePan(areaRef, view.forget);
  useSidebarResize(asideRef, handleRef, view.recenter);

  // ---------- what is open ----------

  const itemOf = (w, o) => (o ? w[o.kind].find((item) => item.id === o.id) ?? null : null);
  const openItem = itemOf(world, open);
  // the location being looked at: the open one, or the open event's
  const viewed = open?.kind === "locations" ? openItem
    : open?.kind === "events" && openItem ? placeOf(world, openItem) : undefined;

  const focusItem = (kind, item) => {
    ({ countries: view.focusCountry, locations: view.focusPlace, events: view.focusEvent })[kind](item);
  };
  const refocus = () => {  // fit the view to whatever is open
    const o = openRef.current, item = itemOf(worldRef.current, o);
    if (item) focusItem(o.kind, item);
    else view.showWholeMap();
  };

  // ---------- changing the project ----------

  const commit = (change) => { setWorld((w) => change(w)); setDirty(true); };
  const patch = (kind, id, fields) =>
    commit((w) => ({ ...w, [kind]: w[kind].map((item) => (item.id === id ? { ...item, ...fields } : item)) }));
  const remove = (kind, id) => commit((w) => ({ ...w, [kind]: w[kind].filter((item) => item.id !== id) }));
  const add = (kind, item) => commit((w) => ({ ...w, [kind]: [...w[kind], item] }));

  // ---------- effects: title, working copy, leaving, measuring, the map image ----------

  useEffect(() => { document.title = `${world.name} · Atlas Worldtracker`; }, [world.name]);

  // Keeps a working copy in the browser, so reloading the page loses nothing
  useEffect(() => {
    const timer = setTimeout(() => storeSession({ project: world, dirty }).catch(console.error), 300);
    return () => clearTimeout(timer);
  }, [world, dirty]);

  useEffect(() => {
    const warn = (event) => { if (dirtyRef.current) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // image pixels per screen pixel, so dots and labels stay the same size on screen
  useEffect(() => {
    const overlay = overlayRef.current;
    const measure = () => setUnit(world.map.width / (overlay.getBoundingClientRect().width || world.map.width));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(overlay);
    return () => observer.disconnect();
  }, [world.map.width]);

  // A new map image (or the first one): wait for its shape, then fit the view
  useEffect(() => {
    let stale = false;
    const image = imageRef.current;
    (image.decode ? image.decode() : Promise.resolve()).catch(() => {}).then(() => { if (!stale) refocus(); });
    return () => { stale = true; };
  }, [world.map.image]);  // eslint-disable-line react-hooks/exhaustive-deps

  // After the list is rebuilt: scroll to a card, or put keyboard focus back on its name
  useEffect(() => {
    if (!attention) return;
    const card = listRef.current.querySelector(`[data-id="${CSS.escape(attention.id)}"]`);
    if (!card) return;
    if (attention.scroll) card.scrollIntoView({ block: "nearest" });
    if (attention.focus) card.querySelector(".title")?.focus();
  }, [attention]);

  // The sort menu closes on a click elsewhere, or Escape
  useEffect(() => {
    if (!sortOpen) return;
    const onClick = (event) => { if (!sortWrapRef.current.contains(event.target)) setSortOpen(false); };
    const onKey = (event) => { if (event.key === "Escape") setSortOpen(false); };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [sortOpen]);

  // ---------- opening things ----------

  // Clicking a card (or its name): open it, or close it if it was open
  const toggle = (kind, item, event) => {
    const wasOpen = open?.kind === kind && open.id === item.id;
    setOpen(wasOpen ? null : { kind, id: item.id });
    setMode(null);
    // keep keyboard focus on the rebuilt name; a mouse click gets no focus ring
    if (!event.detail) setAttention({ id: item.id, focus: true });
    if (wasOpen) view.showWholeMap();
    else focusItem(kind, item);
  };

  // A link inside a card, to a location or an event
  const openLinked = (kind, item) => {
    setTab(kind);
    setOpen({ kind, id: item.id });
    setMode(null);
    focusItem(kind, item);
  };

  // Clicking a country or a name on the map opens it, like clicking it in the list
  const openFromMap = (kind, item, event) => {
    if (mode) return;         // while drawing, clicks add points instead
    event.stopPropagation();  // the map has zoomed by now, so the map's own click handler must not see this click
    setTab(kind);
    setOpen({ kind, id: item.id });
    setAttention({ id: item.id, scroll: true });
    focusItem(kind, item);
  };

  const selectTab = (next) => {
    setTab(next);
    setOpen(null);
    setMode(null);
    setSortOpen(false);
    view.showWholeMap();
  };

  const addItem = () => {
    if (tab === "locations") {
      if (!world.countries.length) return alert("Add a country first, so the location can belong to it.");
      setDialog({ type: "askCountry" });
      return;
    }
    const item = { name: "", description: "", id: newId() };
    if (tab === "countries") {
      item.color = COLORS[world.countries.length % COLORS.length];
      item.borders = [];
    } else {
      item.color = EVENT_COLOR;
      item.act = "I";
    }
    add(tab, item);
    setOpen({ kind: tab, id: item.id });  // new items start open, so you can fill them in
    setMode(null);
    setDialog({ type: EDIT[tab], id: item.id });  // fill in the new item right away
  };

  const createPlace = (choice) => {
    const item = { name: "", description: "", id: newId(), ...choice };
    add("locations", item);
    setOpen({ kind: "locations", id: item.id });
    setMode(null);
    setDialog({ type: "editPlace", id: item.id });
  };

  // ---------- the map ----------

  const onOverlayClick = (event) => {
    const box = overlayRef.current.getBoundingClientRect();
    const x = Math.round((event.clientX - box.left) / box.width * world.map.width);
    const y = Math.round((event.clientY - box.top) / box.height * world.map.height);
    if (!mode) {
      // clicking where no country has borders goes back to the normal view
      const onCountry = world.countries.some((c) => c.borders.some((p) => inside([x, y], p)));
      if (open && !onCountry) {
        setOpen(null);
        view.showWholeMap();
      }
      return;
    }
    if (mode.type === "place") {
      patch("locations", mode.id, { x, y });
      setMode(null);
    } else {
      setMode({ ...mode, points: [...mode.points, [x, y]] });
    }
  };

  const finishShape = () => {
    if (mode.points.length < 3) return alert("A shape needs at least 3 points.");
    patch("countries", mode.id, { borders: [mode.points] });  // the new shape replaces whatever was drawn before
    setMode(null);
  };
  const undoPoint = () => setMode({ ...mode, points: mode.points.slice(0, -1) });

  const hint = !mode ? ""
    : mode.type === "place" ? "Click the map to place the location."
    : "Click the map to add points (at least 3).";

  // ---------- saving, renaming, changing the map ----------

  const save = () => {
    downloadProject(world);
    setDirty(false);
    storeSession({ project: world, dirty: false }).catch(console.error);
  };

  const changeMap = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";  // lets you pick the same file again
    if (!file) return;
    try {
      if (!IMAGE_TYPES.includes(file.type)) {
        throw new Error("The map must be a PNG, JPG or WEBP image.");
      }
      const image = await readAsDataURL(file);
      const size = await imageSize(image);
      const old = worldRef.current.map;
      if (size.width !== old.width || size.height !== old.height) setDialog({ type: "resize", size, image });
      else applyNewMap(image, size, "keep");  // same size: borders and positions stay exactly where they are
    } catch (error) {
      alert(error.message);
    }
  };

  const applyNewMap = (image, size, answer) => {
    setDialog(null);
    setMode(null);
    commit((w) => {
      const scaled = answer === "scale" ? scaleEverything(w, size.width / w.map.width, size.height / w.map.height) : w;
      return { ...scaled, map: { ...size, image } };
    });  // the view refits once the new image has loaded
  };

  // ---------- pop-ups ----------

  const renderDialog = () => {
    if (!dialog) return null;
    const close = () => setDialog(null);
    switch (dialog.type) {
      case "editCountry": {
        const country = world.countries.find((c) => c.id === dialog.id);
        if (!country) return null;
        return <EditCountry country={country} onClose={close}
          onChange={(fields) => patch("countries", country.id, fields)}
          onDraw={() => { close(); setMode({ type: "border", id: country.id, points: [] }); }}
          onClear={() => patch("countries", country.id, { borders: [] })}
          onDelete={() => { remove("countries", country.id); setOpen(null); close(); }} />;
      }
      case "editPlace": {
        const place = world.locations.find((p) => p.id === dialog.id);
        if (!place) return null;
        const closeAndShow = () => { close(); if (open?.id === place.id) view.focusPlace(place); else view.showWholeMap(); };
        return <EditPlace place={place} world={world} onClose={closeAndShow}
          onChange={(fields) => patch("locations", place.id, fields)}
          onPosition={() => { closeAndShow(); setMode({ type: "place", id: place.id }); }}
          onDelete={() => { remove("locations", place.id); setOpen(null); close(); view.showWholeMap(); }} />;
      }
      case "editEvent": {
        const happening = world.events.find((h) => h.id === dialog.id);
        if (!happening) return null;
        return <EditEvent happening={happening} world={world}
          onClose={() => { close(); if (open?.id === happening.id) view.focusEvent(happening); else view.showWholeMap(); }}
          onChange={(fields) => patch("events", happening.id, fields)}
          onDelete={() => { remove("events", happening.id); setOpen(null); close(); view.showWholeMap(); }} />;
      }
      case "askCountry":
        return <AskCountry world={world} onCreate={createPlace} onClose={close} />;
      case "resize":
        return <AskResize oldMap={world.map} size={dialog.size} onClose={close}
          onAnswer={(answer) => applyNewMap(dialog.image, dialog.size, answer)} />;
      case "mapWarning":
        return <MapWarning onClose={close}
          onAgree={() => { close(); mapInputRef.current.click(); }} />;  // still inside the click, so the picker may open
      case "rename":
        return <Rename name={world.name} onClose={close}
          onRename={(name) => { if (name && name !== world.name) commit((w) => ({ ...w, name })); close(); }} />;
      default:
        return null;
    }
  };

  // ---------- the page ----------

  const cards = sortedItems(world, tab, sortBy).map((item) => {
    const isOpen = open?.kind === tab && open.id === item.id;
    const shared = { open: isOpen, world,
      onToggle: (event) => toggle(tab, item, event),
      onEdit: () => setDialog({ type: EDIT[tab], id: item.id }) };
    if (tab === "countries") return <CountryCard key={item.id} {...shared} country={item} onOpenPlace={(p) => openLinked("locations", p)} />;
    if (tab === "locations") return <PlaceCard key={item.id} {...shared} place={item} onOpenEvent={(h) => openLinked("events", h)} />;
    return <EventCard key={item.id} {...shared} happening={item} />;
  });

  return (
    <div id="editor">
      <nav>
        <div className="nav-side">
          <button id="home-button" className="secondary" onClick={() => { location.href = "index.html"; }}>← Home</button>
        </div>
        <div id="title-group">
          <h1 id="world-name">{world.name}</h1>
          <button id="rename-button" className="secondary" title="Rename world" aria-label="Rename world"
                  onClick={() => setDialog({ type: "rename" })}>✎</button>
        </div>
        <div className="nav-side right">
          <button id="map-button" className="secondary" onClick={() => setDialog({ type: "mapWarning" })}>Change map</button>
          <button id="save-button" onClick={save}>Save project</button>
        </div>
        <input id="map-input" type="file" accept="image/png,image/jpeg,image/webp" hidden ref={mapInputRef} onChange={changeMap} />
      </nav>

      <div id="workspace">
        <aside ref={asideRef}>
          <div className="row" id="tabs">
            {TABS.map(([key, text]) => (
              <button key={key} data-tab={key} className={key === tab ? "active" : undefined}
                      onClick={() => selectTab(key)}>{text}</button>
            ))}
          </div>
          <div id="list-toolbar">
            <div id="sort-wrap" ref={sortWrapRef} hidden={!SORTS[tab]}>
              <button id="sort-button" className="secondary small" aria-haspopup="true" aria-expanded={sortOpen}
                      onClick={() => setSortOpen((o) => !o)}>Sort ▾</button>
              <div id="sort-menu" hidden={!sortOpen}>
                <h3>Sort by</h3>
                {SORTS[tab]?.map(([value, text]) => (
                  <label key={value}>
                    <input type="radio" name="sort" value={value} checked={sortBy[tab] === value}
                           onChange={() => { setSortBy({ ...sortBy, [tab]: value }); setSortOpen(false); }} />
                    {text}
                  </label>
                ))}
              </div>
            </div>
            <button id="add-button" className="small" onClick={addItem}>Add {SINGULAR[tab]}</button>
          </div>
          <div id="list" ref={listRef}>{cards}</div>
        </aside>
        <div id="sidebar-handle" ref={handleRef} title="Drag to resize"></div>

        <div id="map-area" ref={areaRef}>
          <div id="draw-bar" hidden={!mode}>
            <span id="draw-hint">{hint}</span>
            <button id="finish-button" hidden={mode?.type !== "border"} onClick={finishShape}>Finish shape</button>
            <button id="undo-button" className="secondary" hidden={mode?.type !== "border"} onClick={undoPoint}>Undo point</button>
            <button id="cancel-button" className="secondary" onClick={() => setMode(null)}>Cancel</button>
          </div>
          <div id="stage" ref={stageRef}>
            <img id="map-image" ref={imageRef} src={world.map.image} alt="World map" />
            <Overlay world={world} openItem={openItem} viewed={viewed} mode={mode} unit={unit}
                     showLocations={showLocations} showEvents={showEvents} svgRef={overlayRef}
                     onClick={onOverlayClick}
                     onCountryClick={(country, event) => openFromMap("countries", country, event)}
                     onPlaceClick={(place, event) => openFromMap("locations", place, event)} />
          </div>
        </div>

        <div id="options">
          <label><input type="checkbox" id="show-locations" checked={showLocations}
                        onChange={(e) => setShowLocations(e.target.checked)} /> Show locations</label>
          <label><input type="checkbox" id="show-events" checked={showEvents}
                        onChange={(e) => setShowEvents(e.target.checked)} /> Show events</label>
        </div>
        <div id="zoom-controls">
          <button id="zoom-in" title="Zoom in" aria-label="Zoom in" onClick={() => view.zoomBy(1.25)}>+</button>
          <button id="zoom-out" title="Zoom out" aria-label="Zoom out" onClick={() => view.zoomBy(1 / 1.25)}>−</button>
        </div>
      </div>

      {renderDialog()}
    </div>
  );
}
