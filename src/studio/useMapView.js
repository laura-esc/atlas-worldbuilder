import { useCallback, useRef } from "react";
import { placeOf } from "../shared/project.js";

// The zoomed and scrolled view of the map. Zoom and the centred point live in refs
// and are applied straight to the stage and the scroll position, because the
// measurements they need are only right after layout, not during a render.
export default function useMapView({ areaRef, stageRef, worldRef }) {
  const zoomRef = useRef(1);
  const centeredRef = useRef(null);  // the image point last put in the middle, if any

  const applyZoom = useCallback(() => {
    const stage = stageRef.current;
    stage.style.borderWidth = "0";
    stage.style.width = `${zoomRef.current * 100}%`;
  }, [stageRef]);

  // Apply the current zoom with image point (x, y) in the middle of the view
  const centerOn = useCallback((x, y) => {
    centeredRef.current = { x, y };
    const area = areaRef.current, stage = stageRef.current;
    const width = area.clientWidth, height = area.clientHeight;
    applyZoom();

    // invisible space around the map, so countries near an edge can be centred too
    stage.style.borderWidth = `${height / 2}px ${width / 2}px`;
    const scale = stage.clientWidth / worldRef.current.map.width;
    area.scrollTo(
      stage.clientLeft + x * scale - area.clientWidth / 2,
      stage.clientTop + y * scale - area.clientHeight / 2);
  }, [areaRef, stageRef, worldRef, applyZoom]);

  // The country's bounding box and the zoom at which it fills most of the view,
  // or null when it has no borders yet
  const countryView = useCallback((country) => {
    const points = country.borders.flat();
    if (!points.length) return null;

    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);

    const area = areaRef.current;
    const width = area.clientWidth, height = area.clientHeight;
    const fit = width / worldRef.current.map.width;  // screen pixels per image pixel at zoom 1
    const zoom = Math.max(0.5, Math.min(8,
      0.7 * width / (Math.max(right - left, 1) * fit),
      0.7 * height / (Math.max(bottom - top, 1) * fit)));
    return { zoom, x: (left + right) / 2, y: (top + bottom) / 2 };
  }, [areaRef, worldRef]);

  const showWholeMap = useCallback(() => {
    zoomRef.current = 1;
    centeredRef.current = null;
    applyZoom();
    areaRef.current.scrollTo(0, 0);
  }, [areaRef, applyZoom]);

  // Zoom so the country fills most of the view, with its middle in the middle
  const focusCountry = useCallback((country) => {
    const view = countryView(country);
    if (!view) return showWholeMap();  // nothing to zoom to yet
    zoomRef.current = view.zoom;
    centerOn(view.x, view.y);
  }, [countryView, showWholeMap, centerOn]);

  // An open place sits in the middle, at the scale its country is viewed at.
  // A place not yet put on the map shows its country instead.
  const focusPlace = useCallback((place) => {
    const country = worldRef.current.countries.find((c) => c.id === place.countryId);
    if (typeof place.x !== "number") return country ? focusCountry(country) : showWholeMap();
    const view = country && countryView(country);
    zoomRef.current = view ? view.zoom : Math.max(zoomRef.current, 1);
    centerOn(place.x, place.y);
  }, [worldRef, focusCountry, showWholeMap, countryView, centerOn]);

  const focusEvent = useCallback((happening) => {
    const place = placeOf(worldRef.current, happening);
    if (place) focusPlace(place);
    else showWholeMap();
  }, [worldRef, focusPlace, showWholeMap]);

  // Zoom in or out by a step, keeping whatever is in the middle of the view there
  const zoomBy = useCallback((factor) => {
    const area = areaRef.current, stage = stageRef.current;
    let { x, y } = centeredRef.current || {};
    if (!centeredRef.current) {
      // work out which image point is currently in the middle
      const scale = stage.clientWidth / worldRef.current.map.width;
      x = (area.scrollLeft + area.clientWidth / 2 - stage.clientLeft) / scale;
      y = (area.scrollTop + area.clientHeight / 2 - stage.clientTop) / scale;
    }
    zoomRef.current = Math.max(0.5, Math.min(8, zoomRef.current * factor));
    centerOn(x, y);
  }, [areaRef, stageRef, worldRef, centerOn]);

  // After the view's size changed: keep the focused point in the middle
  const recenter = useCallback(() => {
    const c = centeredRef.current;
    if (c) centerOn(c.x, c.y);
  }, [centerOn]);

  // After the user scrolled by hand: the view is wherever they left it
  const forget = useCallback(() => { centeredRef.current = null; }, []);

  return { focusCountry, focusPlace, focusEvent, showWholeMap, zoomBy, recenter, forget };
}
