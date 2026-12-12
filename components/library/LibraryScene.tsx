"use client";
import { useLanguage } from "@/components/Language";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Book } from "@/lib/types";
import type { createLibraryScene } from "@/lib/library-scene";
export type LibrarySceneHandle = { turn: (radians: number) => void };
type Props = {
  books: Book[];
  onSelect: (id: number) => void;
  onHeading: (degrees: number) => void;
  onFallback: () => void;
};
export default forwardRef<LibrarySceneHandle, Props>(function LibraryScene(
  { books, onSelect, onHeading, onFallback },
  ref,
) {
  const { t } = useLanguage();

  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof createLibraryScene> | null>(null);
  const yaw = useRef(0);
  const [failed, setFailed] = useState(false);
  useImperativeHandle(ref, () => ({ turn: (radians) => engine.current?.turn(radians) }), []);
  useEffect(() => {
    let cancelled = false;
    const fail = () => {
      if (!cancelled) {
        setFailed(true);
        onFallback();
      }
    };
    if (!window.WebGL2RenderingContext) {
      queueMicrotask(fail);
      return () => {
        cancelled = true;
      };
    }
    import("@/lib/library-scene")
      .then(({ createLibraryScene }) => {
        if (cancelled || !host.current) return;
        const stored = Number(sessionStorage.getItem("library-heading"));
        engine.current = createLibraryScene(host.current, books, yaw.current || stored || 0, {
          select: onSelect,
          heading: onHeading,
          failure: fail,
          translate: t,
        });
      })
      .catch(fail);
    return () => {
      cancelled = true;
      if (engine.current) {
        yaw.current = engine.current.yaw();
        sessionStorage.setItem("library-heading", String(yaw.current));
        engine.current.dispose();
        engine.current = null;
      }
    };
  }, [t, books, onSelect, onHeading, onFallback]);
  return (
    <div
      className="library-scene"
      ref={host}
      role="region"
      aria-label={t("360 degree library. Drag or swipe to look around, or use the rotation buttons.")}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          engine.current?.turn(((event.key === "ArrowLeft" ? 1 : -1) * Math.PI) / 8);
        }
      }}
    >
      {failed && (
        <div className="scene-fallback">
          <h2>{t("The library is still open.")}</h2>
          <p>
            {t("3D viewing is unavailable on this device. Browse all available titles using the catalog.")}
          </p>
        </div>
      )}
    </div>
  );
});
