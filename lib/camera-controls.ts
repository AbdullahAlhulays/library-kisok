// Pointer events cover mouse, pen and touch without a second controls library.
export function cameraControls(element: HTMLElement, handlers: {
  rotate: (radians: number) => void;
  zoom: (delta: number) => void;
  pick: (x: number, y: number) => void;
  hover: (x: number, y: number) => void;
}) {
  let pointer: { id: number; x: number; startX: number; startY: number; moved: boolean } | undefined;
  const down = (event: PointerEvent) => {
    if (pointer || (event.pointerType === "mouse" && event.button !== 0)) return;
    pointer = { id: event.pointerId, x: event.clientX, startX: event.clientX, startY: event.clientY, moved: false };
    element.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (!pointer) { handlers.hover(event.clientX, event.clientY); return; }
    if (event.pointerId !== pointer.id) return;
    pointer.moved ||= Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 7;
    if (pointer.moved) {
      handlers.rotate((event.clientX - pointer.x) * 0.0045);
      element.style.cursor = "grabbing";
    }
    pointer.x = event.clientX;
  };
  const up = (event: PointerEvent) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const select = !pointer.moved && event.type === "pointerup";
    pointer = undefined;
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    element.style.cursor = "grab";
    if (select) handlers.pick(event.clientX, event.clientY);
  };
  const leave = () => { if (!pointer) handlers.hover(-10000, -10000); };
  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    handlers.zoom(event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1));
  };
  element.addEventListener("wheel", wheel, { passive: false });
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", up);
  element.addEventListener("pointerleave", leave);
  return () => {
    element.removeEventListener("wheel", wheel);
    element.removeEventListener("pointerdown", down); element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up); element.removeEventListener("pointercancel", up); element.removeEventListener("pointerleave", leave);
  };
}
