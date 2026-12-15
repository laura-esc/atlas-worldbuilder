# Atlas Worldtracker

Draw borders, pin locations and record events on a map of your own world.
Everything runs in the browser; projects are saved as `.world.json` files.

## Running it

```
npm install     # once
npm run dev     # local server with live reload, at http://localhost:5173/
npm run build   # production files in dist/
npm run preview # serve dist/ locally
```

The app is built with React and Vite. Deploy the contents of `dist/` to any static host.

## Layout

| Path | What it is |
|---|---|
| `index.html`, `src/home/` | Home page: create or open a project |
| `studio.html`, `src/studio/` | The editor |
| `src/shared/` | Project format, IndexedDB session, file helpers |
| `style.css`, `favicon.svg` | Styling and icon |
| `old-vanilla/` | The previous framework-free version, kept for reference |
