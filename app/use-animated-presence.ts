"use client";

import { useEffect, useState } from "react";

const transitionDuration = 200;

export function useAnimatedPresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<"entering" | "open" | "closing">(open ? "entering" : "closing");

  useEffect(() => {
    let frame = 0;
    let nextFrame = 0;
    let timer = 0;

    if (open) {
      frame = window.requestAnimationFrame(() => {
        setMounted(true);
        setPhase("entering");
        nextFrame = window.requestAnimationFrame(() => setPhase("open"));
      });
    } else if (mounted) {
      frame = window.requestAnimationFrame(() => setPhase("closing"));
      timer = window.setTimeout(() => setMounted(false), transitionDuration);
    }

    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(nextFrame);
      window.clearTimeout(timer);
    };
  }, [mounted, open]);

  return { mounted, className: `is-${phase}` };
}

export function useAnimatedValuePresence<T>(value: T | null) {
  const presence = useAnimatedPresence(value !== null);
  const [renderedValue, setRenderedValue] = useState<T | null>(value);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (value !== null) setRenderedValue(value);
      else if (!presence.mounted) setRenderedValue(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [presence.mounted, value]);

  return { ...presence, value: renderedValue };
}
