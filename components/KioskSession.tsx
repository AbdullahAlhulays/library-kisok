"use client";
import { useLanguage } from "@/components/Language";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const idleMs = 120000;
const pending = "folio-reset-pending";
let closing = false;

// Lock before waiting for a network response. A failed reset stays locked and retries.
async function endVisit(notify = true) {
  if (closing) return;
  closing = true;
  document.querySelectorAll("dialog[open]").forEach((d) => (d as HTMLDialogElement).close());
  document.body.dataset.locked = "true";
  sessionStorage.setItem(pending, "1");
  sessionStorage.removeItem("folio-active");
  sessionStorage.removeItem("folio-checkout");
  for (const key of Object.keys(sessionStorage))
    if (key.startsWith("checkout:")) sessionStorage.removeItem(key);
  if (notify && "BroadcastChannel" in window) {
    const bus = new BroadcastChannel("folio-visit");
    bus.postMessage("end");
    bus.close();
  }
  try {
    const result = await fetch("/api/checkout/session", {
      method: "DELETE",
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) throw Error();
    sessionStorage.removeItem(pending);
    window.location.replace("/");
  } catch {
    closing = false;
    setTimeout(() => void endVisit(false), 3000);
  }
}

export function EndVisit({ label = "End visit" }: { label?: string }) {
  const { t } = useLanguage();
  return (
    <button type="button" className="end-visit secondary" onClick={() => void endVisit()}>
      {t(label)}
    </button>
  );
}

export default function KioskSession() {
  const { t } = useLanguage();

  const path = usePathname();
  useEffect(() => {
    if (path !== "/" && !/^\/(checkout|receipts)\//.test(path)) return;
    if (path !== "/") sessionStorage.setItem("folio-checkout", "1");
    if (sessionStorage.getItem(pending) || (path === "/" && sessionStorage.getItem("folio-checkout"))) {
      void endVisit();
      return;
    }
    const receipt = path.startsWith("/receipts/");
    let expires = Infinity;
    let timer: number;
    const end = () => void endVisit();
    const activity = () => {
      if (Date.now() >= expires) return end();
      if (receipt && expires !== Infinity) return;
      sessionStorage.setItem("folio-active", "1");
      expires = Date.now() + idleMs;
      clearTimeout(timer);
      timer = window.setTimeout(end, idleMs);
    };
    if (path !== "/" || sessionStorage.getItem("folio-active")) activity();
    const check = () => {
      if (Date.now() >= expires) end();
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) end();
    };
    const conceal = (e: PageTransitionEvent) => {
      if (e.persisted) document.body.dataset.locked = "true";
    };
    const bus = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("folio-visit") : null;
    if (bus) bus.onmessage = () => void endVisit(false);
    const events = ["pointerdown", "keydown", "input", "wheel"];
    for (const event of events) window.addEventListener(event, activity, true);
    window.addEventListener("pagehide", conceal);
    window.addEventListener("pageshow", restore);
    window.addEventListener("popstate", end);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      bus?.close();
      for (const event of events) window.removeEventListener(event, activity, true);
      window.removeEventListener("pagehide", conceal);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("popstate", end);
      document.removeEventListener("visibilitychange", check);
    };
  }, [path]);
  return (
    <div className="session-lock" role="status">
      {t("Clearing this visit…")}
      <br />
      {t("Please wait while the kiosk reconnects.")}
    </div>
  );
}
