import React, { useEffect, useRef } from 'react';

const REDUCED_MOTION_FRAME = 150;
const ANIMATION_SPEED = 0.85;

const BACKDROP_CONFIG = {
  cityscape: {
    load: () => import('../../assets/cityscape-motion.json'),
    preserveAspectRatio: 'xMidYMid slice',
    containerClass:
      'inset-0 h-full w-full mix-blend-multiply dark:mix-blend-normal dark:invert dark:opacity-75',
  },
  energy: {
    load: () => import('../../assets/wind-turbines-solar-energy.json'),
    preserveAspectRatio: 'xMidYMax slice',
    containerClass:
      'inset-x-0 bottom-0 h-[300px] sm:h-[420px] lg:h-[560px] dark:invert dark:hue-rotate-180 dark:opacity-60',
  },
};

/**
 * Ambient looping Lottie backdrop for Services and About screens.
 * Lazily loads lottie_light + vector JSON and pauses when hidden or offscreen.
 */
export default function ServicesBackdrop({ variant = 'cityscape', className = '' }) {
  const config = BACKDROP_CONFIG[variant] || BACKDROP_CONFIG.cityscape;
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
      config.load(),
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
            preserveAspectRatio: config.preserveAspectRatio,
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
  }, [variant]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      <div
        ref={animContainerRef}
        className={`absolute ${config.containerClass} [&>svg]:block [&>svg]:h-full [&>svg]:w-full`}
      />
    </div>
  );
}
