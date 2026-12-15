# Atlas Worldtracker

A map-first worldbuilding tool for writers and game masters. Upload an image of your world, draw the borders of its countries, pin its locations, and record the events that happen in them. Everything runs in your browser and your project is saved as a single file on your computer. There is no account, no server and no upload.

## Features

- **Countries**: draw borders directly on the map, give each one a colour and a description.
- **Locations**: pin places inside countries with a circle, star or triangle marker.
- **Events**: attach happenings to locations, grouped into acts, each with its own colour.
- **Map navigation**: zoom buttons, drag to pan, click a country or a name on the map to open it, hover to see country names.
- **Sidebar**: switch between countries, locations and events, sort them, resize the panel by dragging its edge.
- **Saving**: download the project as a `.world.json` file and open it again later. A working copy stays in the browser, so reloading the page loses nothing.
- **Changing the map**: swap the image at any time; if the new one has a different size you can scale borders and pins to fit or keep their pixel positions.

## Using it

1. Open the home page and choose **Start new world**. Give it a name and pick a PNG, JPG or WEBP image of your map (up to 4000 × 4000 px).
2. In the studio, use the **Countries** tab and **Add country**. Name it, pick a colour, then **Draw borders** and click points on the map. **Finish shape** closes the outline; drawing again replaces the previous one.
3. Switch to **Locations**, add one, choose its country and icon, then **Place on map** and click where it belongs.
4. Switch to **Events** to record what happens at a location, in which act.
5. Click **Save project** to download the file. To continue later, choose **Open project** on the home page and pick it.

Click a card in the sidebar to open it and zoom the map to it. Click an empty part of the map to go back to the whole map. Press Escape to close any pop-up.

## Running it locally

You need [Node.js](https://nodejs.org/) 18 or newer.

```
npm install      # once, to fetch dependencies
npm run dev      # development server with live reload at http://localhost:5173/
npm run build    # production files in dist/
npm run preview  # serve the production build locally
```

To deploy, publish the contents of `dist/` on any static host such as GitHub Pages or Netlify. The build uses relative paths, so it works from a sub-folder as well as a domain root.

## Tech stack

React 19 and Vite, with plain CSS and no other runtime dependencies. The map overlay is SVG. The browser's IndexedDB holds the working copy between page loads, localStorage remembers the sidebar width, and native `<dialog>` elements provide the pop-ups.

## Project layout

| Path | Purpose |
|---|---|
| `index.html`, `src/home/` | Home page: create a new world or open a saved one |
| `studio.html`, `src/studio/` | The editor: sidebar, map, dialogs and map interactions |
| `src/shared/project.js` | The project format, validation and pure helpers |
| `src/shared/storage.js` | IndexedDB session hand-off and image file helpers |
| `style.css` | All styling, including the phone layout |
| `favicon.svg` | The globe icon |
| `old-vanilla/` | The previous framework-free version, kept for reference |

Inside `src/studio/`, `Editor.jsx` owns the state and wires everything together, `Overlay.jsx` draws borders, markers and labels, `cards.jsx` and `dialogs.jsx` are the sidebar entries and pop-ups, and the `use*.js` hooks handle zooming and centring, mouse panning and sidebar resizing.

## Project file format

A `.world.json` file is plain JSON:

```json
{
  "version": 1,
  "name": "My world",
  "map": { "width": 1600, "height": 1200, "image": "data:image/png;base64,..." },
  "countries": [
    { "id": "k3x9", "name": "Aland", "description": "", "color": "#c0392b",
      "borders": [[[120, 80], [640, 90], [600, 420]]] }
  ],
  "locations": [
    { "id": "m2q7", "name": "Townsville", "description": "", "countryId": "k3x9",
      "icon": "star", "x": 300, "y": 240 }
  ],
  "events": [
    { "id": "p8r1", "name": "The Founding", "description": "", "locationId": "m2q7",
      "act": "II", "color": "#7d3c98" }
  ]
}
```

Coordinates are in pixels of the map image. The image is embedded in the file, so a project is self-contained and can be moved between computers.

## Browser support

Any current desktop browser. On screens narrower than 700 px the sidebar moves below the map. Dragging to pan is mouse-only; touch uses the browser's own scrolling.
