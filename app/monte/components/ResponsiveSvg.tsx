"use client";

import * as React from "react";

export function useElementSize<T extends HTMLElement>() {
  const ref = React.useRef<T | null>(null);
  const [size, setSize] = React.useState({ width: 0, height: 0 });

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (!cr) return;
      setSize({ width: cr.width, height: cr.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return { ref, size };
}

export function ResponsiveSvg({
  height = 280,
  children,
  className,
}: {
  height?: number;
  className?: string;
  children: (args: { width: number; height: number }) => React.ReactNode;
}) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const w = Math.max(0, Math.floor(size.width));
  const h = height;

  return (
    <div ref={ref} className={["min-w-0", className].filter(Boolean).join(" ")} style={{ width: "100%" }}>
      <svg width={w} height={h} role="img">
        {w > 0 ? children({ width: w, height: h }) : null}
      </svg>
    </div>
  );
}

