import { useEffect, useRef } from "react";

// Drag the strip beside the sidebar to make it wider or narrower
export default function useSidebarResize(asideRef, handleRef, onResize) {
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;

  useEffect(() => {
    const aside = asideRef.current, handle = handleRef.current;
    const saved = Number(localStorage.getItem("sidebarWidth"));
    if (saved) aside.style.width = `${saved}px`;

    let startX, startWidth;
    const down = (event) => {
      startX = event.clientX;
      startWidth = aside.getBoundingClientRect().width;
      handle.setPointerCapture(event.pointerId);
      document.body.classList.add("resizing");
    };
    const move = (event) => {
      if (startX === undefined) return;
      aside.style.width = `${startWidth + event.clientX - startX}px`;  // CSS min/max-width clamp it
      onResizeRef.current();
    };
    const up = () => {
      if (startX === undefined) return;
      startX = undefined;
      document.body.classList.remove("resizing");
      localStorage.setItem("sidebarWidth", Math.round(aside.getBoundingClientRect().width));
    };

    handle.addEventListener("pointerdown", down);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
    return () => {
      handle.removeEventListener("pointerdown", down);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      document.body.classList.remove("resizing");
    };
  }, [asideRef, handleRef]);
}
