import React, { useEffect, useRef } from 'react';

const LEFT_STOP_FRAME = 150;
const RIGHT_STOP_FRAME = 89;
const ANIMATION_SPEED = 0.8;
let hasPlayedInitialEntrance = false;

export default function HeroSkylineBackdrop({ className = '' }) {
  const hostRef = useRef(null);
  const leftContainerRef = useRef(null);
  const rightContainerRef = useRef(null);

  useEffect(() => {
    const hostEl = hostRef.current;
    const leftEl = leftContainerRef.current;
    const rightEl = rightContainerRef.current;
    if (!hostEl || !leftEl || !rightEl) return undefined;

    let cancelled = false;
    let isInView = true;

    const motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const specs = [
      {
        container: leftEl,
        stopFrame: LEFT_STOP_FRAME,
        preserveAspectRatio: 'xMaxYMax meet',
        loadData: () => import('../../assets/skyline-building.json'),
      },
      {
        container: rightEl,
        stopFrame: RIGHT_STOP_FRAME,
        preserveAspectRatio: 'xMaxYMax meet',
        loadData: () => import('../../assets/building-build.json'),
      },
    ];

    const entries = [];

    const lockAtFinalFrame = (entry) => {
      if (!entry.anim) return;
      entry.done = true;
      entry.anim.loop = false;
      entry.anim.goToAndStop(entry.stopFrame, true);
      if (entries.length === specs.length && entries.every((item) => item.done)) {
        hasPlayedInitialEntrance = true;
      }
    };

    const syncPlayback = () => {
      const lockAll = Boolean(motionQuery?.matches || hasPlayedInitialEntrance);
      entries.forEach((entry) => {
        if (!entry.anim) return;
        if (lockAll || entry.done) {
          lockAtFinalFrame(entry);
          return;
        }
        if (document.hidden || !isInView) {
          entry.anim.pause();
        } else {
          entry.anim.play();
        }
      });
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
      ...specs.map((spec) => spec.loadData()),
    ])
      .then(([lottieMod, ...dataMods]) => {
        if (cancelled) return;
        const lottie = lottieMod.default || lottieMod;

        specs.forEach((spec, idx) => {
          if (!spec.container) return;
          const animationData = dataMods[idx]?.default || dataMods[idx];
          if (!animationData) return;

          const entry = {
            anim: null,
            stopFrame: spec.stopFrame,
            done: false,
            onEnterFrame: null,
            onComplete: null,
          };

          const anim = lottie.loadAnimation({
            container: spec.container,
            renderer: 'svg',
            loop: false,
            autoplay: false,
            animationData,
            rendererSettings: {
              preserveAspectRatio: spec.preserveAspectRatio,
            },
          });

          anim.setSpeed(ANIMATION_SPEED);

          entry.anim = anim;
          entry.onEnterFrame = () => {
            if (!entry.anim || entry.done) return;
            if (entry.anim.currentRawFrame >= entry.stopFrame) {
              lockAtFinalFrame(entry);
            }
          };
          entry.onComplete = () => {
            lockAtFinalFrame(entry);
          };

          anim.addEventListener('enterFrame', entry.onEnterFrame);
          anim.addEventListener('complete', entry.onComplete);
          entries.push(entry);

          if (motionQuery?.matches || hasPlayedInitialEntrance) {
            lockAtFinalFrame(entry);
          } else if (!document.hidden && isInView) {
            anim.goToAndPlay(0, true);
          } else {
            anim.goToAndStop(0, true);
          }
        });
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
      entries.forEach((entry) => {
        if (!entry.anim) return;
        if (entry.onEnterFrame) entry.anim.removeEventListener('enterFrame', entry.onEnterFrame);
        if (entry.onComplete) entry.anim.removeEventListener('complete', entry.onComplete);
        entry.anim.destroy();
        entry.anim = null;
      });
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Left bottom animated skyline */}
      <div
        ref={leftContainerRef}
        className="absolute bottom-0 left-0 w-[72%] sm:w-[58%] md:w-[48%] h-[220px] sm:h-[300px] md:h-[80%] -scale-x-100 dark:opacity-35 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
      />
      {/* Right bottom animated line-art buildings */}
      <div
        ref={rightContainerRef}
        className="absolute bottom-0 right-0 w-[105%] sm:w-[78%] md:w-[60%] lg:w-[56%] aspect-video translate-y-[22%] text-brand-navy opacity-25 dark:opacity-30 [&>svg]:block [&>svg]:h-full [&>svg]:w-full [&_path]:!stroke-current"
      />
    </div>
  );
}
