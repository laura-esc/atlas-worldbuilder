import { useEffect, useRef } from "react";

// Drag the map with the mouse to look around. Touch keeps the browser's own scrolling.
export default function usePan(areaRef, onPanned) {
  const onPannedRef = useRef(onPanned);
  onPannedRef.current = onPanned;

  useEffect(() => {
    const area = areaRef.current;
    let drag = null;  // { x, y, left, top, moved } while the mouse button is down
    let swallowClick = false;

    const down = (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (event.target.closest("button, input, label")) return;  // the draw bar's controls
      drag = { x: event.clientX, y: event.clientY, left: area.scrollLeft, top: area.scrollTop, moved: false };
    };
    const move = (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;  // still a click, not a drag
      drag.moved = true;
      document.body.classList.add("panning");
      area.scrollTo(drag.left - dx, drag.top - dy);
    };
    const up = () => {
      if (!drag) return;
      if (drag.moved) onPannedRef.current();
      swallowClick = drag.moved;  // the click that ends a drag must not open or place anything
      setTimeout(() => { swallowClick = false; }, 0);
      drag = null;
      document.body.classList.remove("panning");
    };
    const click = (event) => { if (swallowClick) event.stopPropagation(); };
    const dragstart = (event) => event.preventDefault();  // no ghost image while dragging

    area.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    area.addEventListener("click", click, true);
    area.addEventListener("dragstart", dragstart);
    return () => {
      area.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      area.removeEventListener("click", click, true);
      area.removeEventListener("dragstart", dragstart);
      document.body.classList.remove("panning");
    };
  }, [areaRef]);
}
