import { useEffect, useState } from 'react';

/**
 * An element's content width in whole pixels, kept current as it resizes; 0
 * before layout. Returns a callback ref so an element that mounts late (after
 * data loads) is still measured.
 */
export function useElementWidth<T extends Element>() {
  const [element, setElement] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    ro.observe(element);
    return () => ro.disconnect();
  }, [element]);
  return [setElement, width, element] as const;
}
