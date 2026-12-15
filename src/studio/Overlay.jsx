import { Fragment } from "react";

// The shape that marks a location on the map; "unit" keeps it the same size at any zoom
function Marker({ place, unit }) {
  const { x, y } = place;
  const path = (points) => (
    <path className="marker"
      d={"M" + points.map(([dx, dy]) => `${x + dx * unit} ${y + dy * unit}`).join("L") + "Z"} />
  );
  if (place.icon === "star") {
    return path([[0, -8], [2, -2], [8, 0], [2, 2], [0, 8], [-2, 2], [-8, 0], [-2, -2]]);
  }
  if (place.icon === "triangle") return path([[0, -7], [6.5, 5], [-6.5, 5]]);
  return <circle cx={x} cy={y} r={5 * unit} />;
}

// The SVG drawn over the map image: borders, markers, names, and the shape being drawn.
// Everything is in image pixels; "unit" is image pixels per screen pixel, so dots
// and labels stay the same size on screen at any zoom.
export default function Overlay({ world, openItem, viewed, mode, unit, showLocations, showEvents,
                                  svgRef, onClick, onCountryClick, onPlaceClick }) {
  const label = (x, y, text, extra) => (
    <text transform={`translate(${x} ${y}) scale(${unit})`} textAnchor="middle" {...extra}>{text}</text>
  );
  const viewedCountry = viewed?.countryId ?? openItem?.id;

  return (
    <svg id="overlay" ref={svgRef} viewBox={`0 0 ${world.map.width} ${world.map.height}`}
         className={mode ? "drawing" : undefined} onClick={onClick}>
      {world.countries.map((country) => {
        const first = country.borders[0];
        const average = (axis) => first.reduce((sum, p) => sum + p[axis], 0) / first.length;
        return (
          <g key={country.id} className="country" onClick={(event) => onCountryClick(country, event)}>
            {country.borders.map((points, i) => (
              <polygon key={i} points={points.join(" ")} fill={country.color} stroke={country.color} />
            ))}
            {/* names only show while the mouse is over a country, and not at all while something is open */}
            {first && !openItem && label(average(0), average(1), country.name, { className: "hover-label" })}
          </g>
        );
      })}

      {world.locations.map((place) => {
        if (typeof place.x !== "number") return null;
        // names only show for the country being viewed (and for the open location itself)
        const named = place === viewed || Boolean(viewedCountry && place.countryId === viewedCountry);
        const size = 16 * unit;  // yellow square centred on the icon, covering it
        return (
          <Fragment key={place.id}>
            {(showLocations || named) && <Marker place={place} unit={unit} />}
            {showEvents && world.events.some((e) => e.locationId === place.id) && (
              <rect className="event-dot" x={place.x - size / 2} y={place.y - size / 2} width={size} height={size} />
            )}
            {named && label(place.x, place.y - 10 * unit, place.name,
              { className: "place-label", onClick: (event) => onPlaceClick(place, event) })}
          </Fragment>
        );
      })}

      {mode?.type === "border" && (
        <>
          <polyline points={mode.points.join(" ")} />
          {mode.points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4 * unit} />)}
        </>
      )}
    </svg>
  );
}
