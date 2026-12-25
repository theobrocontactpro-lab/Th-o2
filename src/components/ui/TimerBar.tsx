import { useEffect, useId, useRef, useState } from 'react';
import { soundFx } from '../../lib/sound';

interface TimerBarProps {
  endsAt: number | null;
  durationMs: number;
  serverOffsetMs: number;
  label?: string;
}

type UrgencyBand = 'normal' | 'warn' | 'urgent';

const DIAL_RADIUS = 17;
const PIE_RADIUS = DIAL_RADIUS / 2;
const PIE_CIRCUMFERENCE = 2 * Math.PI * PIE_RADIUS;

export function TimerBar({ endsAt, durationMs, serverOffsetMs, label }: TimerBarProps) {
  const gradId = useId();
  const pieRef = useRef<SVGCircleElement | null>(null);
  const handRef = useRef<SVGLineElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const lastSecRef = useRef<number | null>(null);
  const lastBandRef = useRef<UrgencyBand>('normal');

  // Only re-render React when the urgency band changes (at most twice per timer)
  const [band, setBand] = useState<UrgencyBand>('normal');

  useEffect(() => {
    if (!endsAt || durationMs <= 0) {
      lastSecRef.current = null;
      lastBandRef.current = 'normal';
      setBand('normal');
      return;
    }

    let frameId = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const serverNow = Date.now() + serverOffsetMs;
      const left = Math.max(0, endsAt - serverNow);
      const progress = Math.min(1, Math.max(0, left / durationMs));
      const sec = Math.ceil(left / 1000);

      // Direct SVG DOM mutation for crisp 60fps radial drain with zero React re-renders
      if (pieRef.current) {
        pieRef.current.setAttribute('stroke-dashoffset', `${-(1 - progress) * PIE_CIRCUMFERENCE}`);
      }
      if (handRef.current) {
        const angle = (1 - progress) * 360;
        handRef.current.setAttribute('transform', `rotate(${angle} 24 24)`);
      }

      if (lastSecRef.current !== sec) {
        lastSecRef.current = sec;
        if (wrapRef.current) {
          wrapRef.current.setAttribute(
            'aria-label',
            label ? `${label} : ${sec} secondes restantes` : `${sec} secondes restantes`
          );
        }
        const nextBand: UrgencyBand = sec <= 5 ? 'urgent' : sec <= 10 ? 'warn' : 'normal';
        if (lastBandRef.current !== nextBand) {
          lastBandRef.current = nextBand;
          setBand(nextBand);
        }
        if (sec <= 5 && sec > 0) {
          soundFx.urgentTick();
        }
      }

      if (left > 0) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
    };
  }, [endsAt, durationMs, serverOffsetMs, label]);

  if (!endsAt || durationMs <= 0) return null;

  const isUrgent = band === 'urgent';
  const initialLeft = Math.max(0, endsAt - (Date.now() + serverOffsetMs));
  const initialProgress = Math.min(1, Math.max(0, initialLeft / durationMs));
  const initialSec = Math.ceil(initialLeft / 1000);
  const initialOffset = -(1 - initialProgress) * PIE_CIRCUMFERENCE;
  const initialAngle = (1 - initialProgress) * 360;

  return (
    <div
      ref={wrapRef}
      role="timer"
      className="w-full flex items-center justify-between gap-3 py-0.5"
      aria-label={label ? `${label} : ${initialSec} secondes restantes` : `${initialSec} secondes restantes`}
    >
      {isUrgent && (
        <div
          aria-hidden="true"
          className="animate-urgency-vignette pointer-events-none fixed inset-0 z-30 shadow-[inset_0_0_90px_rgba(239,68,68,0.45)]"
        />
      )}
      <span
        className={`text-xs sm:text-sm font-medium truncate transition-colors ${
          isUrgent ? 'text-[#FFE2A8]' : 'text-slate-300'
        }`}
      >
        {label || 'Temps restant'}
      </span>

      <div
        className={`relative shrink-0 w-11 h-12 flex items-center justify-center rounded-full transition-transform ${
          isUrgent ? 'animate-pulse drop-shadow-[0_0_10px_rgba(245,184,65,0.65)]' : 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.4)]'
        }`}
      >
        <svg
          viewBox="0 -4 48 52"
          className="w-full h-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFE599" />
              <stop offset="45%" stopColor="#F5B841" />
              <stop offset="100%" stopColor="#B87A14" />
            </linearGradient>
          </defs>

          {/* Top crown stem & cap */}
          <rect x="21.5" y="-1.5" width="5" height="4" rx="1" fill={`url(#${gradId})`} />
          <rect x="18.5" y="-3.8" width="11" height="3.2" rx="1.6" fill={`url(#${gradId})`} />

          {/* Outer golden ring */}
          <circle cx="24" cy="24" r="21.5" fill={`url(#${gradId})`} />
          <circle cx="24" cy="24" r="18.4" fill="#9E6B12" opacity="0.55" />

          {/* Inner dark dial background revealed as the white circle empties */}
          <circle cx="24" cy="24" r={DIAL_RADIUS} fill="#14182B" />

          {/* Draining white circular pie (sweeps clockwise from 12 o'clock) */}
          <circle
            ref={pieRef}
            cx="24"
            cy="24"
            r={PIE_RADIUS}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={DIAL_RADIUS}
            strokeLinecap="butt"
            strokeDasharray={`${PIE_CIRCUMFERENCE} ${PIE_CIRCUMFERENCE}`}
            strokeDashoffset={initialOffset}
            transform="rotate(-90 24 24)"
          />

          {/* Subtle cardinal ticks */}
          <line x1="24" y1="7" x2="24" y2="9.4" stroke="#B87A14" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />
          <line x1="41" y1="24" x2="38.6" y2="24" stroke="#B87A14" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />
          <line x1="24" y1="41" x2="24" y2="38.6" stroke="#B87A14" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />
          <line x1="7" y1="24" x2="9.4" y2="24" stroke="#B87A14" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />

          {/* Golden clock hand following the radial edge */}
          <line
            ref={handRef}
            x1="24"
            y1="24"
            x2="24"
            y2="7.5"
            stroke="#D99A26"
            strokeWidth="1.6"
            strokeLinecap="round"
            transform={`rotate(${initialAngle} 24 24)`}
          />

          {/* Center pin */}
          <circle cx="24" cy="24" r="2.1" fill={`url(#${gradId})`} stroke="#7A4F09" strokeWidth="0.6" />
        </svg>
      </div>
    </div>
  );
}
