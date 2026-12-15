import { countryColor, placeOf } from "../shared/project.js";

// One entry in the sidebar: just its name, or its details when open.
// Clicking anywhere on it does what clicking its name does, unless the click
// landed on another control inside it, or the user was selecting text.
function Card({ id, color, open, name, editLabel, editFirst, onToggle, onEdit, children }) {
  const onCardClick = (event) => {
    if (event.target.closest("button, a, input, select, textarea, label")) return;
    if (window.getSelection()?.toString()) return;
    onToggle(event);
  };
  const title = (
    <button type="button" className="title" aria-expanded={open} onClick={onToggle}>{name}</button>
  );
  const edit = open && (
    <button type="button" className="edit" title={editLabel} aria-label={editLabel} onClick={onEdit}>✎</button>
  );
  return (
    <div className="card" data-id={id} style={{ borderLeft: `6px solid ${color}` }} onClick={onCardClick}>
      <div className="card-header">{editFirst ? <>{edit}{title}</> : <>{title}{edit}</>}</div>
      {open && children}
    </div>
  );
}

export function CountryCard({ country, world, open, onToggle, onEdit, onOpenPlace }) {
  const locations = world.locations.filter((place) => place.countryId === country.id);
  return (
    <Card id={country.id} color={countryColor(world, country.id)} open={open}
          name={country.name || "Unnamed country"} editLabel="Edit country" editFirst
          onToggle={onToggle} onEdit={onEdit}>
      <p className={country.description ? "description" : "empty"}>{country.description || "No description yet."}</p>
      <h3>Locations</h3>
      {locations.length ? (
        <ul>
          {locations.map((place) => (
            <li key={place.id}>
              <button type="button" className="link" onClick={() => onOpenPlace(place)}>
                {place.name || "Unnamed location"}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="empty">No locations yet.</p>}
    </Card>
  );
}

export function PlaceCard({ place, world, open, onToggle, onEdit, onOpenEvent }) {
  const events = world.events.filter((happening) => happening.locationId === place.id);
  return (
    <Card id={place.id} color={countryColor(world, place.countryId)} open={open}
          name={place.name || "Unnamed location"} editLabel="Edit location"
          onToggle={onToggle} onEdit={onEdit}>
      <p className={place.description ? "description" : "empty"}>{place.description || "No description yet."}</p>
      <h3>Events</h3>
      {events.length ? (
        <ul>
          {events.map((happening) => (
            <li key={happening.id}>
              <button type="button" className="link" onClick={() => onOpenEvent(happening)}>
                {happening.name || "Unnamed event"}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="empty">No events yet.</p>}
    </Card>
  );
}

export function EventCard({ happening, world, open, onToggle, onEdit }) {
  const place = placeOf(world, happening);
  return (
    <Card id={happening.id} color={happening.color} open={open}
          name={happening.name || "Unnamed event"} editLabel="Edit event"
          onToggle={onToggle} onEdit={onEdit}>
      <p><strong>Act {happening.act}</strong></p>
      <p className="empty">{place ? `Location: ${place.name || "Unnamed location"}` : "No location yet."}</p>
      <p className={happening.description ? "description" : "empty"}>{happening.description || "No description yet."}</p>
    </Card>
  );
}
