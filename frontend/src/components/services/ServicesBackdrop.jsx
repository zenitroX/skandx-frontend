import React, { useEffect, useRef } from 'react';

const REDUCED_MOTION_FRAME = 150;
const ANIMATION_SPEED = 0.85;

/**
 * Ambient looping Lottie backdrop for the Services screen.
 * Lazily loads lottie_light + vector JSON and pauses when hidden or offscreen.
 */
export default function ServicesBackdrop({ className = '' }) {
  const hostRef = useRef(null);
  const animContainerRef = useRef(null);

  useEffect(() => {
    const hostEl = hostRef.current;
    const containerEl = animContainerRef.current;
    if (!hostEl || !containerEl) return undefined;

    let cancelled = false;
    let isInView = true;
    let anim = null;

    const motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const syncPlayback = () => {
      if (!anim) return;
      if (motionQuery?.matches) {
        anim.loop = false;
        anim.goToAndStop(REDUCED_MOTION_FRAME, true);
        return;
      }
      anim.loop = true;
      if (document.hidden || !isInView) {
        anim.pause();
      } else {
        anim.play();
      }
    };

    let observer = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => {
          isInView = Boolean(entry?.isIntersecting);
          syncPlayback();
        },
        { threshold: 0.05 }
      );
      observer.observe(hostEl);
    }

    document.addEventListener('visibilitychange', syncPlayback);
    if (motionQuery) {
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', syncPlayback);
      } else if (typeof motionQuery.addListener === 'function') {
        motionQuery.addListener(syncPlayback);
      }
    }

    Promise.all([
      import('lottie-web/build/player/lottie_light'),
      import('../../assets/wind-turbines-solar-energy.json'),
    ])
      .then(([lottieMod, dataMod]) => {
        if (cancelled || !containerEl) return;
        const lottie = lottieMod.default || lottieMod;
        const animationData = dataMod?.default || dataMod;
        if (!animationData) return;

        anim = lottie.loadAnimation({
          container: containerEl,
          renderer: 'svg',
          loop: !motionQuery?.matches,
          autoplay: false,
          animationData,
          rendererSettings: {
            preserveAspectRatio: 'xMidYMax slice',
          },
        });

        anim.setSpeed(ANIMATION_SPEED);
        syncPlayback();
      })
      .catch(() => {
        // Non-critical decorative backdrop; fail silently if chunk fails to load
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
      if (motionQuery) {
        if (typeof motionQuery.removeEventListener === 'function') {
          motionQuery.removeEventListener('change', syncPlayback);
        } else if (typeof motionQuery.removeListener === 'function') {
          motionQuery.removeListener(syncPlayback);
        }
      }
      if (anim) {
        anim.destroy();
        anim = null;
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      <div
        ref={animContainerRef}
        className="absolute inset-x-0 bottom-0 h-[300px] sm:h-[420px] lg:h-[560px] dark:brightness-110 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
      />
    </div>
  );
}
