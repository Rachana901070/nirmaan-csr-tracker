"use client";
// Opens the browser's print window once the report's photos have loaded (Download visual report). The person chooses
// "Save as PDF" there. Runs once per page load, and only when the link asked for it (?print=1).
import { useEffect } from "react";

export function AutoPrint() {
  useEffect(() => {
    const images = [...document.images].filter((i) => !i.complete);
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      window.setTimeout(() => window.print(), 150);
    };
    if (images.length === 0) return go();
    let left = images.length;
    const one = () => (--left <= 0 ? go() : undefined);
    images.forEach((i) => { i.addEventListener("load", one, { once: true }); i.addEventListener("error", one, { once: true }); });
    const t = window.setTimeout(go, 5000); // never wait for ever on a slow photo
    return () => window.clearTimeout(t);
  }, []);
  return null;
}
