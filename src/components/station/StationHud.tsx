import { memo, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Hand,
  LogOut,
  Map as MapIcon,
  MapPin,
  Megaphone,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';
import {
  MAP_HEIGHT,
  MAP_IMAGE_URL,
  MAP_ROOMS,
  MAP_WIDTH,
  ROOM_NAME_MAP,
  SABOTAGE_CONSOLES,
} from '../../shared/station/mapData';
import { getMissionDef } from '../../shared/station/missionsData';
import { soundFx } from '../../lib/sound';
import type { SabotageType, StationPublicState } from '../../shared/station/types';
import type { NearbyPrompt } from '../../game/station/StationScene';

interface StationHudProps {
  state: StationPublicState;
  serverOffsetMs: number;
  currentRoom?: string;
  interactPrompt: NearbyPrompt | null;
  canReport: boolean;
  killTargetId: string | null;
  onInteract: () => void;
  onReport: () => void;
  onKill: () => void;
  onTriggerSabotage: (type: SabotageType) => void;
  onTouchVectorChange: (dx: number, dy: number) => void;
  onLeave: () => void;
}

export const StationHud = memo(function StationHud({
  state,
  serverOffsetMs,
  currentRoom,
  interactPrompt,
  canReport,
  killTargetId,
  onInteract,
  onReport,
  onKill,
  onTriggerSabotage,
  onTouchVectorChange,
  onLeave,
}: StationHudProps) {
  const me = state.players.find((p) => p.id === state.myPlayerId);
  const isSaboteur = state.myRole === 'saboteur';
  const [missionsOpen, setMissionsOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight >= 520 : true
  );
  const [mapOpen, setMapOpen] = useState(false);
  const [sabMenuOpen, setSabMenuOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now() + serverOffsetMs);
  const [isTouchDevice, setIsTouchDevice] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 1024
      : false
  );
  const prevSabRef = useRef<string | null>(null);

  // Virtual joystick state (direct DOM transform + cached rect avoids React re-renders on pointermove)
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyGeomRef = useRef<{ cx: number; cy: number; maxR: number } | null>(null);
  const joyActive = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const update = () => setIsTouchDevice(Boolean(mq?.matches) || window.innerWidth < 1024);
    update();
    window.addEventListener('resize', update);
    mq?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      mq?.removeEventListener?.('change', update);
    };
  }, []);

  useEffect(() => {
    const sabKey = state.activeSabotage
      ? `${state.activeSabotage.type}:${state.activeSabotage.startedAt}`
      : null;
    if (sabKey && sabKey !== prevSabRef.current && state.activeSabotage?.type !== 'doors') {
      soundFx.emergencyAlarm();
    }
    prevSabRef.current = sabKey;
  }, [state.activeSabotage]);

  const hasActiveTimer = Boolean(
    state.killCooldownEndsAt ||
      state.sabotageCooldownEndsAt ||
      (state.activeSabotage?.type === 'reactor' && state.activeSabotage.endsAt)
  );

  useEffect(() => {
    setNowMs(Date.now() + serverOffsetMs);
    if (!hasActiveTimer) return;
    const t = window.setInterval(() => setNowMs(Date.now() + serverOffsetMs), 250);
    return () => window.clearInterval(t);
  }, [serverOffsetMs, hasActiveTimer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (!isEditable && (e.key === 'm' || e.key === 'M' || e.key === 'Tab')) {
        e.preventDefault();
        setMapOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setMapOpen(false);
        setSabMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const cacheJoystickGeom = () => {
    const el = joyRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const geom = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      maxR: rect.width * 0.38,
    };
    joyGeomRef.current = geom;
    return geom;
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const geom = joyGeomRef.current || cacheJoystickGeom();
    if (!geom) return;
    let dx = clientX - geom.cx;
    let dy = clientY - geom.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > geom.maxR) {
      dx = (dx / dist) * geom.maxR;
      dy = (dy / dist) * geom.maxR;
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
    onTouchVectorChange(dx / geom.maxR, dy / geom.maxR);
  };

  const resetJoystick = () => {
    joyActive.current = false;
    joyGeomRef.current = null;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    onTouchVectorChange(0, 0);
  };

  const killCooldownSec = state.killCooldownEndsAt
    ? Math.max(0, Math.ceil((state.killCooldownEndsAt - nowMs) / 1000))
    : 0;
  const sabCooldownSec = state.sabotageCooldownEndsAt
    ? Math.max(0, Math.ceil((state.sabotageCooldownEndsAt - nowMs) / 1000))
    : 0;
  const reactorSec =
    state.activeSabotage?.type === 'reactor' && state.activeSabotage.endsAt
      ? Math.max(0, Math.ceil((state.activeSabotage.endsAt - nowMs) / 1000))
      : null;

  const commsOff = state.activeSabotage?.type === 'comms' && !isSaboteur;
  const reactorCritical = state.activeSabotage?.type === 'reactor';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3.5 max-h-dvh select-none">
      {reactorCritical && (
        <div
          className="pointer-events-none fixed inset-0 border-[6px] sm:border-[10px] border-[#EF4444]/65 animate-pulse"
          aria-hidden="true"
        />
      )}
      {/* Top Row: Collective Mission Bar + Sabotage Alert + Mini-Map / Exit */}
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-col gap-1.5 w-[210px] sm:w-full sm:max-w-xs">
          {/* Collective progress bar */}
          <div className="rounded-xl sm:rounded-2xl bg-[#0E101E]/94 border border-[#2C3354] px-2.5 py-1.5 sm:px-3.5 sm:py-2.5">
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-semibold text-slate-300 mb-1 tabular-nums">
              <span>Missions</span>
              <span className="text-[#34D399] font-bold">
                {commsOff ? '??%' : `${state.missionProgressPct}%`}
              </span>
            </div>
            <div className="h-2 sm:h-3 rounded-full bg-[#1B223C] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  !commsOff && state.missionProgressPct >= 75 ? 'mission-bar-hot' : 'bg-[#34D399]'
                }`}
                style={{ width: `${commsOff ? 0 : state.missionProgressPct}%` }}
              />
            </div>
          </div>

          {/* Personal mission list (left collapsible panel) */}
          <div className="rounded-xl sm:rounded-2xl bg-[#0E101E]/92 border border-[#2C3354] overflow-hidden">
            <button
              type="button"
              onClick={() => setMissionsOpen((v) => !v)}
              className="w-full px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between text-[11px] sm:text-xs font-bold text-white"
            >
              <span className="truncate">
                {isSaboteur ? 'Fausses missions' : 'Mes missions'} ({state.myMissions.filter((m) => m.completed).length}/{state.myMissions.length})
              </span>
              {missionsOpen ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
            </button>
            {missionsOpen && (
              <div className="px-2.5 pb-2 sm:px-3 sm:pb-2.5 space-y-1 max-h-28 sm:max-h-48 overflow-y-auto">
                {commsOff ? (
                  <p className="text-xs text-[#FCA5A5] py-2">
                    Communications coupées : répare le relayeur en Communication.
                  </p>
                ) : (
                  state.myMissions.map((m) => {
                    const def = getMissionDef(m.id);
                    const step = def.steps[m.stepIndex];
                    return (
                      <div
                        key={m.id}
                        className={`text-[11px] flex items-start justify-between gap-2 py-0.5 ${
                          m.completed ? 'text-[#34D399] line-through opacity-75' : 'text-slate-200'
                        }`}
                      >
                        <span className="truncate">
                          {def.title}
                          {!m.completed && step ? ` · ${ROOM_NAME_MAP[step.roomId]}` : ''}
                        </span>
                        {m.completed && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* Center: Active sabotage alert OR live room location badge */}
        <div className="flex flex-col items-center gap-1 min-w-0">
          {state.activeSabotage ? (
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-xl sm:rounded-2xl bg-[#7F1D1D]/92 border-2 border-[#EF4444] text-white text-[10px] sm:text-xs font-bold shadow-lg max-w-[180px] sm:max-w-none">
              <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FDE047] shrink-0" />
              <span className="truncate">
                {state.activeSabotage.type === 'reactor'
                  ? `Réacteur · ${reactorSec ?? 0}s`
                  : state.activeSabotage.type === 'lights'
                    ? 'Lumières coupées'
                    : state.activeSabotage.type === 'comms'
                      ? 'Comms coupées'
                      : 'Portes fermées'}
              </span>
            </div>
          ) : currentRoom ? (
            <div className="px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-xl bg-[#0E101E]/88 border border-[#2C3354] text-[10px] sm:text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#38BDF8] shrink-0" />
              <span className="truncate max-w-[120px] sm:max-w-none">{currentRoom}</span>
            </div>
          ) : null}
        </div>

        {/* Top-right controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!me?.alive && (
            <span className="hidden sm:inline px-2.5 py-1.5 rounded-xl bg-[#1E293B]/90 border border-[#64748B] text-[11px] font-semibold text-slate-300">
              Mode fantôme
            </span>
          )}
          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#0E101E]/88 hover:bg-[#202540] border border-[#2C3354] text-white text-xs font-bold flex items-center justify-center gap-1.5"
            aria-label="Ouvrir la mini-carte"
          >
            <MapIcon className="w-4 h-4 text-[#38BDF8]" />
            <span className="hidden sm:inline">Carte</span>
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] rounded-xl bg-[#0E101E]/88 hover:bg-[#3A2232] border border-[#2C3354] text-slate-300 hover:text-[#FB7185] flex items-center justify-center"
            aria-label="Quitter la partie"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Row: Mobile Joystick (left) + Contextual Action Buttons (right) */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        {/* Touch Joystick (visible on touch devices & compact viewports, incl. mobile landscape) */}
        {isTouchDevice ? (
          <div
            ref={joyRef}
            onPointerDown={(e) => {
              joyActive.current = true;
              cacheJoystickGeom();
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!joyActive.current) return;
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerUp={resetJoystick}
            onPointerCancel={resetJoystick}
            className="pointer-events-auto relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#0E101E]/72 border-2 border-white/28 touch-none flex items-center justify-center shrink-0"
          >
            <div
              ref={joyKnobRef}
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/80 border-2 border-[#0E101E] shadow-lg pointer-events-none will-change-transform"
            />
          </div>
        ) : (
          <div className="text-[11px] text-slate-300/80 bg-[#0E101E]/70 px-3 py-1.5 rounded-xl border border-[#2C3354]/70">
            ZQSD / Flèches · E interagir · R signaler {isSaboteur ? '· K éliminer' : ''} · M carte
          </div>
        )}

        {/* Action Buttons */}
        <div className="pointer-events-auto flex flex-wrap items-end justify-end gap-1.5 sm:gap-2.5">
          {isSaboteur && me?.alive && (
            <>
              <div className="relative">
                {sabMenuOpen && (
                  <div className="absolute bottom-full right-0 mb-2 w-44 sm:w-48 rounded-2xl bg-[#171B30] border-2 border-[#2C3354] p-2 space-y-1 shadow-2xl">
                    {(
                      [
                        { id: 'lights', label: 'Couper lumières' },
                        { id: 'reactor', label: 'Saboter réacteur' },
                        { id: 'comms', label: 'Couper comms' },
                        { id: 'doors', label: 'Fermer portes' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onTriggerSabotage(opt.id);
                          setSabMenuOpen(false);
                        }}
                        className="w-full min-h-[36px] sm:min-h-[40px] px-3 rounded-xl bg-[#202540] hover:bg-[#E5484D] text-xs font-bold text-white text-left transition"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  disabled={Boolean(state.activeSabotage) || sabCooldownSec > 0}
                  onClick={() => setSabMenuOpen((v) => !v)}
                  className="min-h-[46px] sm:min-h-[54px] px-3 sm:px-4 rounded-xl sm:rounded-2xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-45 text-white font-extrabold text-[11px] sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-xl border-2 border-[#0E101E]"
                >
                  <Zap className="w-4 h-4 shrink-0" />
                  {sabCooldownSec > 0 ? `${sabCooldownSec}s` : 'Saboter'}
                </button>
              </div>

              <button
                type="button"
                disabled={!killTargetId || killCooldownSec > 0}
                onClick={onKill}
                className="min-h-[46px] sm:min-h-[54px] px-3 sm:px-4 rounded-xl sm:rounded-2xl bg-[#E5484D] hover:bg-[#F87171] disabled:opacity-45 text-white font-extrabold text-[11px] sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-xl border-2 border-[#0E101E]"
              >
                <Crosshair className="w-4 h-4 shrink-0" />
                {killCooldownSec > 0 ? `${killCooldownSec}s` : 'Éliminer'}
              </button>
            </>
          )}

          <button
            type="button"
            disabled={!canReport}
            onClick={onReport}
            className="min-h-[46px] sm:min-h-[54px] px-3 sm:px-4 rounded-xl sm:rounded-2xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-35 text-[#0E101E] font-extrabold text-[11px] sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-xl border-2 border-[#0E101E]"
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            Signaler
          </button>

          <button
            type="button"
            disabled={!interactPrompt}
            onClick={onInteract}
            className="min-h-[48px] sm:min-h-[56px] px-3.5 sm:px-5 rounded-xl sm:rounded-2xl bg-[#38BDF8] hover:bg-[#60CCF9] disabled:opacity-35 text-[#0E101E] font-extrabold text-[11px] sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-xl border-2 border-[#0E101E]"
          >
            {interactPrompt?.kind === 'sabotage' ? (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            ) : (
              <Hand className="w-4 h-4 shrink-0" />
            )}
            <span className="max-w-[110px] sm:max-w-[140px] truncate">
              {interactPrompt ? interactPrompt.label : 'Utiliser'}
            </span>
          </button>
        </div>
      </div>

      {/* Interactive Mini-Map Modal */}
      {mapOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#070A16]/88"
          onClick={() => setMapOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl sm:rounded-3xl bg-[#171B30] border-2 border-[#2C3354] p-3 sm:p-5 space-y-2 sm:space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base sm:text-xl font-extrabold text-white">Plan de la Station Zéro</h2>
              <button
                type="button"
                onClick={() => setMapOpen(false)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-[#202540] text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <svg
              viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
              className="w-full max-h-[68dvh] rounded-xl sm:rounded-2xl bg-[#0D1120] border border-[#2C3354]"
            >
              <image
                href={MAP_IMAGE_URL}
                x={0}
                y={0}
                width={MAP_WIDTH}
                height={MAP_HEIGHT}
                preserveAspectRatio="xMidYMid slice"
              />
              {MAP_ROOMS.map((room) => (
                <text
                  key={room.id}
                  x={room.labelPos.x}
                  y={room.labelPos.y}
                  fill="#FFFFFF"
                  fontSize={44}
                  fontWeight="bold"
                  textAnchor="middle"
                  stroke="#0D1120"
                  strokeWidth={12}
                  paintOrder="stroke"
                >
                  {room.name}
                </text>
              ))}
              {/* Mission dots */}
              {!commsOff &&
                state.myMissions
                  .filter((m) => !m.completed)
                  .map((m) => {
                    const step = getMissionDef(m.id).steps[m.stepIndex];
                    if (!step) return null;
                    return (
                      <circle
                        key={m.id}
                        cx={step.x}
                        cy={step.y}
                        r={34}
                        fill="#FACC15"
                        stroke="#0B1024"
                        strokeWidth={10}
                      />
                    );
                  })}
              {/* Active sabotage repair dot */}
              {state.activeSabotage &&
                state.activeSabotage.type !== 'doors' &&
                SABOTAGE_CONSOLES.filter((c) => c.type === state.activeSabotage!.type).map((c) => (
                  <circle
                    key={c.type}
                    cx={c.x}
                    cy={c.y}
                    r={44}
                    fill="#EF4444"
                    stroke="#FFFFFF"
                    strokeWidth={10}
                  />
                ))}
              {/* Saboteur teammates visible only to saboteurs */}
              {isSaboteur &&
                state.players
                  .filter((p) => p.role === 'saboteur' && p.id !== state.myPlayerId && p.alive)
                  .map((ally) => (
                    <g key={ally.id}>
                      <circle
                        cx={ally.x}
                        cy={ally.y}
                        r={34}
                        fill="#FF6B57"
                        stroke="#FFFFFF"
                        strokeWidth={10}
                      />
                      <text
                        x={ally.x}
                        y={ally.y - 52}
                        fill="#FF8270"
                        fontSize={36}
                        fontWeight="bold"
                        textAnchor="middle"
                        stroke="#0D1120"
                        strokeWidth={10}
                        paintOrder="stroke"
                      >
                        {ally.name}
                      </text>
                    </g>
                  ))}
              {/* Local player dot */}
              {me && (
                <circle
                  cx={me.x}
                  cy={me.y}
                  r={32}
                  fill="#FFFFFF"
                  stroke="#38BDF8"
                  strokeWidth={12}
                />
              )}
            </svg>
            <p className="text-[11px] sm:text-xs text-slate-400 flex flex-wrap gap-3 sm:gap-4 justify-center">
              <span><strong className="text-[#FACC15]">●</strong> Mes missions</span>
              <span><strong className="text-[#EF4444]">●</strong> Sabotage actif</span>
              {isSaboteur && (
                <span><strong className="text-[#FF6B57]">●</strong> Allié saboteur</span>
              )}
              <span><strong className="text-white">●</strong> Ma position</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
});
