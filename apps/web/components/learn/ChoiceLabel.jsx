"use client";

import { useLayoutEffect, useRef } from "react";

// Floor for the shrink. Below this, a capital stops looking like the other options.
const MIN_PX = 13;

/**
 * Label inside a choice button. Multi-word answers wrap. A single long word
 * (Yamoussoukro, Ouagadougou) steps down just enough to stay inside the box.
 */
export default function ChoiceLabel({ children }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const fit = () => {
      el.style.fontSize = "";
      const computed = parseFloat(getComputedStyle(el).fontSize);
      const max = Number.isFinite(computed) ? computed : 16;
      if (el.scrollWidth <= el.clientWidth + 1) return;

      let size = max;
      while (size > MIN_PX && el.scrollWidth > el.clientWidth + 1) {
        size = Math.max(MIN_PX, +(size - 0.5).toFixed(1));
        el.style.fontSize = `${size}px`;
        if (size === MIN_PX) break;
      }
    };

    fit();
    const box = el.parentElement ?? el;
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [children]);

  return (
    <span ref={ref} className="block w-full min-w-0 text-balance leading-tight">
      {children}
    </span>
  );
}
