import React, { useEffect, useRef } from 'react';

const LEFT_STOP_FRAME = 72;
const RIGHT_STOP_FRAME = 89;
const ANIMATION_SPEED = 0.8;
const SCRUB_SMOOTHNESS = 12;
const DEFAULT_HERO_HEIGHT = 440;
let hasPlayedInitialEntrance = false;

function readCombinedScrollTop(mainEl) {
  if (typeof window === 'undefined') return 0;
  return Math.max(
    window.scrollY || 0,
    document.documentElement?.scrollTop || 0,
    document.body?.scrollTop || 0,
    mainEl?.scrollTop || 0
  );
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

export default function HeroSkylineBackdrop({ mode = 'hero', className = '' }) {
  const isFooter = mode === 'footer';
  const hostRef = useRef(null);
  const leftContainerRef = useRef(null);
  const rightContainerRef = useRef(null);

  useEffect(() => {
    const hostEl = hostRef.current;
    const leftEl = leftContainerRef.current;
    const rightEl = rightContainerRef.current;
    if (!hostEl || !rightEl || (!isFooter && !leftEl)) return undefined;

    let cancelled = false;
    let isInView = !isFooter || typeof IntersectionObserver === 'undefined';
    let scrollRafId = 0;
    let lastScrubTime = 0;
    let hostHeight = hostEl.getBoundingClientRect().height || DEFAULT_HERO_HEIGHT;

    const mainEl =
      hostEl.closest('#main') ||
      (typeof document !== 'undefined' ? document.getElementById('main') : null);

    const motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const specs = [
      ...(!isFooter
        ? [
            {
              container: leftEl,
              stopFrame: LEFT_STOP_FRAME,
              preserveAspectRatio: 'xMaxYMax meet',
              loadData: () => import('../../assets/skyline-building.json'),
            },
          ]
        : []),
      {
        container: rightEl,
        stopFrame: RIGHT_STOP_FRAME,
        preserveAspectRatio: 'xMaxYMax meet',
        loadData: () => import('../../assets/building-build.json'),
      },
    ];

    const entries = [];

    const readScrollOffset = () =>
      readCombinedScrollTop(mainEl) ||
      Math.max(0, -hostEl.getBoundingClientRect().top);

    const readProgress = () => {
      const scrubDistance = Math.max(180, Math.round(hostHeight * 0.65));
      return clamp01(readScrollOffset() / scrubDistance);
    };

    const stopScrubLoop = () => {
      if (scrollRafId) {
        cancelAnimationFrame(scrollRafId);
        scrollRafId = 0;
      }
    };

    const applyEntryFrame = (entry, frame, force = false) => {
      if (!entry.anim) return;
      const clamped = Math.min(entry.stopFrame, Math.max(0, frame));
      if (!force && Math.abs(clamped - entry.renderedFrame) < 0.05) return;
      entry.renderedFrame = clamped;
      entry.anim.goToAndStop(clamped, true);
    };

    const lockAtFinalFrame = (entry) => {
      if (!entry.anim) return;
      entry.introDone = true;
      entry.anim.loop = false;
      entry.currentFrame = entry.stopFrame;
      entry.targetFrame = entry.stopFrame;
      applyEntryFrame(entry, entry.stopFrame, true);
      if (!isFooter && entries.length === specs.length && entries.every((item) => item.introDone)) {
        hasPlayedInitialEntrance = true;
      }
    };

    const scrubStep = (now) => {
      scrollRafId = 0;
      if (cancelled || motionQuery?.matches) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastScrubTime) / 1000));
      lastScrubTime = now;
      const alpha = 1 - Math.exp(-SCRUB_SMOOTHNESS * dt);

      let needsNextFrame = false;
      entries.forEach((entry) => {
        if (!entry.anim || !entry.introDone) return;
        const diff = entry.targetFrame - entry.currentFrame;
        if (Math.abs(diff) <= 0.04) {
          entry.currentFrame = entry.targetFrame;
          applyEntryFrame(entry, entry.targetFrame, true);
          return;
        }
        entry.currentFrame += diff * alpha;
        applyEntryFrame(entry, entry.currentFrame);
        needsNextFrame = true;
      });

      if (needsNextFrame) {
        scrollRafId = requestAnimationFrame(scrubStep);
      }
    };

    const scheduleScrubStep = () => {
      if (!scrollRafId && !cancelled) {
        lastScrubTime = performance.now();
        scrollRafId = requestAnimationFrame(scrubStep);
      }
    };

    const finishIntroToScrub = (entry) => {
      if (!entry.anim || entry.introDone) return;
      entry.introDone = true;
      entry.anim.loop = false;
      entry.currentFrame = entry.stopFrame;
      if (isFooter) {
        entry.anim.pause();
        applyEntryFrame(entry, entry.stopFrame, true);
        return;
      }
      if (entries.length === specs.length && entries.every((item) => item.introDone)) {
        hasPlayedInitialEntrance = true;
      }
      const progress = readProgress();
      entry.targetFrame = entry.stopFrame * (1 - progress);
      if (progress <= 0.001) {
        entry.currentFrame = entry.stopFrame;
        applyEntryFrame(entry, entry.stopFrame, true);
      } else {
        scheduleScrubStep();
      }
    };

    const handleScroll = () => {
      if (isFooter || cancelled || motionQuery?.matches || entries.length === 0) return;

      const scrollTop = readScrollOffset();
      const progress = readProgress();

      entries.forEach((entry) => {
        if (!entry.anim) return;
        if (!entry.introDone) {
          // Hand off seamlessly from active intro build once the user starts scrolling
          if (scrollTop <= 6) return;
          const raw = Number(entry.anim.currentRawFrame);
          entry.currentFrame = Number.isFinite(raw)
            ? Math.min(entry.stopFrame, Math.max(0, raw))
            : entry.stopFrame;
          entry.introDone = true;
          entry.anim.pause();
          hasPlayedInitialEntrance = true;
        }
        entry.targetFrame = entry.stopFrame * (1 - progress);
      });

      if (entries.some((entry) => entry.introDone)) {
        scheduleScrubStep();
      }
    };

    const syncPlayback = () => {
      if (motionQuery?.matches) {
        stopScrubLoop();
        entries.forEach((entry) => lockAtFinalFrame(entry));
        return;
      }

      const progress = isFooter ? 0 : readProgress();
      entries.forEach((entry) => {
        if (!entry.anim) return;
        if (entry.introDone || (!isFooter && hasPlayedInitialEntrance)) {
          entry.introDone = true;
          entry.anim.pause();
          entry.targetFrame = entry.stopFrame * (1 - progress);
          entry.currentFrame = entry.targetFrame;
          applyEntryFrame(entry, entry.targetFrame, true);
          return;
        }
        if (document.hidden || !isInView) {
          entry.anim.pause();
        } else {
          entry.anim.play();
        }
      });
    };

    let intersectionObserver = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        ([entry]) => {
          isInView = Boolean(entry?.isIntersecting);
          if (!motionQuery?.matches && (isFooter || !hasPlayedInitialEntrance)) {
            entries.forEach((item) => {
              if (!item.anim || item.introDone) return;
              if (document.hidden || !isInView) item.anim.pause();
              else item.anim.play();
            });
          }
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(hostEl);
    }

    let resizeObserver = null;
    if (!isFooter && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(([entry]) => {
        const nextHeight = entry?.contentRect?.height;
        if (nextHeight > 0) {
          hostHeight = nextHeight;
          handleScroll();
        }
      });
      resizeObserver.observe(hostEl);
    }

    if (!isFooter) {
      window.addEventListener('scroll', handleScroll, { passive: true });
      document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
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
            introDone: false,
            currentFrame: 0,
            targetFrame: spec.stopFrame,
            renderedFrame: -1,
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
            if (!entry.anim || entry.introDone) return;
            if (entry.anim.currentRawFrame >= entry.stopFrame) {
              finishIntroToScrub(entry);
            }
          };
          entry.onComplete = () => {
            finishIntroToScrub(entry);
          };

          anim.addEventListener('enterFrame', entry.onEnterFrame);
          anim.addEventListener('complete', entry.onComplete);
          entries.push(entry);

          if (motionQuery?.matches) {
            lockAtFinalFrame(entry);
          } else if (!isFooter && (hasPlayedInitialEntrance || readScrollOffset() > 6)) {
            const initialFrame = entry.stopFrame * (1 - readProgress());
            entry.introDone = true;
            entry.currentFrame = initialFrame;
            entry.targetFrame = initialFrame;
            applyEntryFrame(entry, initialFrame, true);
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
      stopScrubLoop();
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
      if (!isFooter) {
        window.removeEventListener('scroll', handleScroll);
        document.removeEventListener('scroll', handleScroll, { capture: true });
      }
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
  }, [isFooter]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Left bottom animated skyline (hero only) */}
      {!isFooter && (
        <div
          ref={leftContainerRef}
          className="absolute bottom-0 left-0 w-[72%] sm:w-[58%] md:w-[48%] h-[220px] sm:h-[300px] md:h-[80%] -scale-x-100 dark:opacity-35 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
        />
      )}
      {/* Right bottom animated line-art buildings */}
      <div
        ref={rightContainerRef}
        className={`absolute bottom-0 right-0 aspect-video text-brand-navy [&>svg]:block [&>svg]:h-full [&>svg]:w-full [&_path]:!stroke-current ${
          isFooter
            ? 'w-[90%] sm:w-[68%] md:w-[52%] lg:w-[46%] translate-y-[18%] opacity-20 dark:opacity-25'
            : 'w-[105%] sm:w-[78%] md:w-[60%] lg:w-[56%] translate-y-[22%] opacity-25 dark:opacity-30'
        }`}
      />
    </div>
  );
}
