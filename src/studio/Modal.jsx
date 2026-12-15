import { useEffect, useRef } from "react";

// A native <dialog> that opens as soon as it appears. onClose runs when it is
// dismissed with Escape; buttons inside call the same function themselves.
export default function Modal({ onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  return <dialog ref={ref} onClose={onClose}>{children}</dialog>;
}
