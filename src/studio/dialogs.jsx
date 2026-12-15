import { useState } from "react";
import Modal from "./Modal.jsx";
import { ACTS, ICONS, placeOf } from "../shared/project.js";

function CountrySelect({ world, value, onChange }) {
  return (
    <select value={value ?? ""} onChange={(event) => onChange(event.target.value)}>
      {world.countries.map((c) => <option key={c.id} value={c.id}>{c.name || "Unnamed country"}</option>)}
    </select>
  );
}

function IconSelect({ value, onChange }) {
  return (
    <select value={Object.hasOwn(ICONS, value) ? value : "circle"} onChange={(event) => onChange(event.target.value)}>
      {Object.entries(ICONS).map(([icon, text]) => <option key={icon} value={icon}>{text}</option>)}
    </select>
  );
}

// Pop-up for changing a country: name, description, borders, delete
export function EditCountry({ country, onChange, onDraw, onClear, onDelete, onClose }) {
  return (
    <Modal onClose={onClose}>
      <h2>Edit country</h2>
      <label>Name
        <input value={country.name} maxLength={100} onChange={(e) => onChange({ name: e.target.value })} />
      </label>
      <label>Colour
        <input type="color" value={country.color} onChange={(e) => onChange({ color: e.target.value })} />
      </label>
      <label>Description
        <textarea value={country.description} rows={5} onChange={(e) => onChange({ description: e.target.value })} />
      </label>
      <div className="row">
        <button type="button" className="secondary" onClick={onDraw}>Draw borders</button>
        {country.borders.length > 0 && (
          <button type="button" className="secondary" onClick={() => {
            if (confirm("Remove this country's borders?")) onClear();
          }}>Clear borders</button>
        )}
      </div>
      <div className="row spread">
        <button type="button" className="secondary" onClick={() => {
          if (confirm(`Delete "${country.name || "this country"}"?`)) onDelete();
        }}>Delete country</button>
        <button type="button" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

// Pop-up for changing a place: name, country, description, position, delete
export function EditPlace({ place, world, onChange, onPosition, onDelete, onClose }) {
  return (
    <Modal onClose={onClose}>
      <h2>Edit location</h2>
      <label>Name
        <input value={place.name} maxLength={100} onChange={(e) => onChange({ name: e.target.value })} />
      </label>
      <label>Country
        <CountrySelect world={world} value={place.countryId} onChange={(countryId) => onChange({ countryId })} />
      </label>
      <label>Map icon
        <IconSelect value={place.icon} onChange={(icon) => onChange({ icon })} />
      </label>
      <label>Description
        <textarea value={place.description} rows={5} onChange={(e) => onChange({ description: e.target.value })} />
      </label>
      <div className="row">
        <button type="button" className="secondary" onClick={onPosition}>
          {typeof place.x === "number" ? "Change position" : "Place on map"}
        </button>
      </div>
      <div className="row spread">
        <button type="button" className="secondary" onClick={() => {
          if (confirm(`Delete "${place.name || "this location"}"?`)) onDelete();
        }}>Delete location</button>
        <button type="button" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

// Pop-up for changing an event: name, location, act, colour, description, delete
export function EditEvent({ happening, world, onChange, onDelete, onClose }) {
  return (
    <Modal onClose={onClose}>
      <h2>Edit event</h2>
      <label>Name
        <input value={happening.name} maxLength={100} onChange={(e) => onChange({ name: e.target.value })} />
      </label>
      <label>Location
        <select value={placeOf(world, happening)?.id ?? ""} onChange={(e) => onChange({ locationId: e.target.value })}>
          <option value="">No location</option>
          {world.locations.map((p) => <option key={p.id} value={p.id}>{p.name || "Unnamed location"}</option>)}
        </select>
      </label>
      <label>Act
        <select value={happening.act} onChange={(e) => onChange({ act: e.target.value })}>
          {ACTS.map((act) => <option key={act} value={act}>Act {act}</option>)}
        </select>
      </label>
      <label>Colour
        <input type="color" value={happening.color} onChange={(e) => onChange({ color: e.target.value })} />
      </label>
      <label>Description
        <textarea value={happening.description} rows={5} onChange={(e) => onChange({ description: e.target.value })} />
      </label>
      <div className="row spread">
        <button type="button" className="secondary" onClick={() => {
          if (confirm(`Delete "${happening.name || "this event"}"?`)) onDelete();
        }}>Delete event</button>
        <button type="button" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

// Pop-up for a new location's country and icon
export function AskCountry({ world, onCreate, onClose }) {
  const [countryId, setCountryId] = useState(world.countries[0].id);
  const [icon, setIcon] = useState("circle");
  return (
    <Modal onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); onCreate({ countryId, icon }); }}>
        <h2>New location</h2>
        <label>Which country does it belong to?
          <CountrySelect world={world} value={countryId} onChange={setCountryId} />
        </label>
        <label>Map icon
          <IconSelect value={icon} onChange={setIcon} />
        </label>
        <div className="row">
          <button>Create</button>
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

// Ask what to do with borders and positions when the new image has another size
export function AskResize({ oldMap, size, onAnswer, onClose }) {
  return (
    <Modal onClose={onClose}>
      <h2>Different size</h2>
      <p>
        The new map is {size.width} × {size.height} px and the current one is {oldMap.width} × {oldMap.height} px.
        Borders and locations are stored as pixel positions, so what should happen to them?
      </p>
      <div className="stack">
        <button type="button" onClick={() => onAnswer("scale")}>Scale them to the new size</button>
        <button type="button" className="secondary" onClick={() => onAnswer("keep")}>Keep their pixel positions</button>
        <button type="button" className="secondary" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

// A warning before picking a new map; agreeing opens the file picker
export function MapWarning({ onAgree, onClose }) {
  return (
    <Modal onClose={onClose}>
      <h2>Warning!</h2>
      <p>If the new map image is a different size, the locations and borders might not line up properly.</p>
      <div className="row spread">
        <button type="button" onClick={onAgree}>I understand</button>
        <button type="button" className="secondary" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

export function Rename({ name, onRename, onClose }) {
  const [value, setValue] = useState(name);
  return (
    <Modal onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); onRename(value.trim()); }}>
        <h2>Rename world</h2>
        <label>World name
          <input value={value} maxLength={100} required onChange={(e) => setValue(e.target.value)} />
        </label>
        <div className="row">
          <button>Save name</button>
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
