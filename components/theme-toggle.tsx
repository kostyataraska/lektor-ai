"use client";

import { useSyncExternalStore } from "react";

const EVENT = "lektor-ai:theme-changed";

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

const isDark = () => document.documentElement.classList.contains("dark");

export default function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  function toggle() {
    const next = !isDark();
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("lektor-ai:theme", next ? "dark" : "light");
    } catch {
      // выбор темы просто не запомнится
    }
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      aria-label="Тёмная тема"
      className="absolute right-4 top-4 z-10 rounded-full border-2 border-emerald-200 bg-white px-3 py-1.5 text-sm font-bold text-emerald-800 shadow-sm transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
    >
      <span aria-hidden="true">{dark ? "☀️" : "🌙"}</span> {dark ? "Светлая" : "Тёмная"}
    </button>
  );
}
