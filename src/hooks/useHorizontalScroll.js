import { useState, useEffect, useRef, useCallback } from 'react';

export function useHorizontalScroll(depCount = 0) {
  const ref = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [update, depCount]);

  const scrollBy = useCallback((delta) => {
    ref.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  return { ref, canScrollLeft, canScrollRight, scrollBy };
}
