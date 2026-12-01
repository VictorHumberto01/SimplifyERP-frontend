"use client";

import { useEffect, useState } from "react";

const format = (date: Date) => date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Relógio da barra do terminal (vazio no SSR para não divergir na hidratação). */
export function useClock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => setTime(format(new Date()));
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 15_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, []);
  return time;
}
