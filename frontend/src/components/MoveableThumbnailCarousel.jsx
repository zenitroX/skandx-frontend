import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, MotionConfig, useMotionValue } from 'motion/react';

const THUMB_W = 44; // inactive thumbnail width (px)
const THUMB_ACTIVE_W = 112; // active thumbnail widens to a wide aspect ratio
const THUMB_H = 60;
const GAP = 8;
const SPRING = { type: 'spring', stiffness: 300, damping: 32 };

/** Measures an element's width and keeps it current on resize. */
function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(el.offsetWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** Centre x of thumbnail `i` inside the strip when `active` is the wide one. */
function thumbCenter(i, active) {
  const left = i * (THUMB_W + GAP) + (i > active ? THUMB_ACTIVE_W - THUMB_W : 0);
  return left + (i === active ? THUMB_ACTIVE_W : THUMB_W) / 2;
}

/**
 * Draggable media carousel with a filmstrip of thumbnails; the active thumbnail
 * widens and the strip slides to keep it centred. Both rows can be dragged.
 */
export default function MoveableThumbnailCarousel({
  slides,
  activeIndex,
  onChange,
  renderSlide,
  renderThumb,
  thumbLabel,
  overlay,
}) {
  const count = slides.length;
  const go = (i) => onChange(Math.max(0, Math.min(count - 1, i)));

  // Main track
  const frameRef = useRef(null);
  const frameW = useWidth(frameRef);
  const trackX = useMotionValue(0);
  useEffect(() => {
    if (!frameW) return undefined;
    const controls = animate(trackX, -activeIndex * frameW, SPRING);
    return () => controls.stop();
  }, [activeIndex, frameW, trackX]);

  const onTrackDragEnd = (_, { offset, velocity }) => {
    const swipe = offset.x + velocity.x * 0.2;
    if (swipe < -frameW / 5) go(activeIndex + 1);
    else if (swipe > frameW / 5) go(activeIndex - 1);
    else animate(trackX, -activeIndex * frameW, SPRING); // snap back
  };

  // Filmstrip
  const stripRef = useRef(null);
  const stripW = useWidth(stripRef);
  const stripX = useMotionValue(0);
  const dragged = useRef(false);
  useEffect(() => {
    if (!stripW) return undefined;
    const controls = animate(stripX, stripW / 2 - thumbCenter(activeIndex, activeIndex), SPRING);
    return () => controls.stop();
  }, [activeIndex, stripW, stripX]);

  const onStripDragEnd = () => {
    const centre = stripW / 2 - stripX.get();
    let nearest = 0;
    for (let i = 1; i < count; i += 1) {
      if (Math.abs(thumbCenter(i, activeIndex) - centre) < Math.abs(thumbCenter(nearest, activeIndex) - centre)) {
        nearest = i;
      }
    }
    if (nearest === activeIndex) animate(stripX, stripW / 2 - thumbCenter(activeIndex, activeIndex), SPRING);
    else go(nearest);
    setTimeout(() => {
      dragged.current = false;
    }, 0);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={frameRef}
        className="relative overflow-hidden rounded-lg border border-border bg-media-surface touch-pan-y"
      >
        <motion.div
          className="flex w-full cursor-grab active:cursor-grabbing"
          style={{ x: trackX }}
          drag={count > 1 ? 'x' : false}
          dragConstraints={{ left: -(count - 1) * frameW, right: 0 }}
          dragElastic={0.12}
          onDragEnd={onTrackDragEnd}
        >
          {slides.map((slide, idx) => (
            <div key={idx} className="w-full shrink-0 select-none [&_img]:pointer-events-none">
              {renderSlide(slide, idx)}
            </div>
          ))}
        </motion.div>
        {overlay}
      </div>

      {count > 1 && (
        <div ref={stripRef} className="relative overflow-hidden py-1 touch-pan-y">
          <motion.div
            className="flex w-max cursor-grab active:cursor-grabbing"
            style={{ x: stripX, gap: GAP }}
            drag="x"
            dragMomentum={false}
            onDragStart={() => {
              dragged.current = true;
            }}
            onDragEnd={onStripDragEnd}
          >
            {slides.map((slide, idx) => {
              const active = idx === activeIndex;
              return (
                <motion.button
                  key={idx}
                  type="button"
                  aria-label={thumbLabel(slide, idx)}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => {
                    if (!dragged.current) go(idx);
                  }}
                  initial={false}
                  animate={{ width: active ? THUMB_ACTIVE_W : THUMB_W, opacity: active ? 1 : 0.6 }}
                  transition={SPRING}
                  style={{ height: THUMB_H }}
                  className={`relative shrink-0 overflow-hidden rounded-md bg-media-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active ? 'ring-2 ring-foreground' : 'hover:opacity-100'
                  }`}
                >
                  {renderThumb(slide, idx)}
                </motion.button>
              );
            })}
          </motion.div>
        </div>
      )}
    </MotionConfig>
  );
}
