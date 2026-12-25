import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { RotateCw } from 'lucide-react';
import { emitAck, getSocket } from '../../lib/socket';
import { haptic, isSoundMuted, soundFx, toggleSoundMute } from '../../lib/sound';
import { PhaseBanner } from '../ui/PhaseBanner';
import { PLAYER_AVATARS } from '../../shared/constants';
import { MAP_IMAGE_URL } from '../../shared/station/mapData';
import type {
  MissionId,
  SabotageType,
  StationColorId,
  StationJoinResponse,
  StationPositionTuple,
  StationPublicState,
  StationSettings,
  StationSkinId,
} from '../../shared/station/types';
import type { NearbyPrompt } from '../../game/station/StationScene';
import { SoloStationEngine, type SoloRolePreference } from '../../game/station/soloEngine';
import { AstronautAvatar } from './AstronautAvatar';
import { StationMainMenu } from './StationMainMenu';
import { StationLobby } from './StationLobby';
import { StationHud } from './StationHud';

const loadPhaserView = () =>
  import('../../game/station/StationPhaserView').then((m) => ({ default: m.StationPhaserView }));
const StationPhaserView = lazy(loadPhaserView);
const StationMeetingModal = lazy(() =>
  import('./StationMeetingModal').then((m) => ({ default: m.StationMeetingModal }))
);
const StationEndScreen = lazy(() =>
  import('./StationEndScreen').then((m) => ({ default: m.StationEndScreen }))
);
const MissionModal = lazy(() =>
  import('./missions/MissionModal').then((m) => ({ default: m.MissionModal }))
);
const SabotageRepairModal = lazy(() =>
  import('./missions/SabotageRepairModal').then((m) => ({ default: m.SabotageRepairModal }))
);

const PROFILE_KEY = 'station_zero_profile_v2';
const SESSION_KEY = 'station_zero_session_v1';

interface LocalProfile {
  name: string;
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar: string;
  photoDataUrl?: string;
}

function loadLocalProfile(): LocalProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY) || localStorage.getItem('station_zero_profile_v1');
    if (raw) {
      const p = JSON.parse(raw) as Partial<LocalProfile>;
      if (p.colorId && p.skinId) {
        return {
          name: p.name || '',
          colorId: p.colorId,
          skinId: p.skinId,
          avatar:
            p.avatar && (PLAYER_AVATARS as readonly string[]).includes(p.avatar)
              ? p.avatar
              : PLAYER_AVATARS[0],
          photoDataUrl: typeof p.photoDataUrl === 'string' ? p.photoDataUrl : undefined,
        };
      }
    }
  } catch {
    // ignore
  }
  return { name: '', colorId: 'corail', skinId: 'etoile', avatar: PLAYER_AVATARS[0] };
}

function saveLocalProfile(profile: LocalProfile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    try {
      const { photoDataUrl: _omit, ...light } = profile;
      void _omit;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(light));
    } catch {
      // ignore
    }
  }
}

function saveStationSession(session: { roomCode: string; playerToken: string } | null) {
  try {
    if (!session) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

function tryLockLandscape() {
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape') => Promise<void>;
    };
    orientation?.lock?.('landscape')?.catch(() => {});
  } catch {
    // unsupported browser
  }
}

interface StationZeroRootProps {
  initialRoomCode: string;
  onBackToPlatform: () => void;
}

export function StationZeroRoot({ initialRoomCode, onBackToPlatform }: StationZeroRootProps) {
  const [profile, setProfile] = useState<LocalProfile>(() => loadLocalProfile());
  const [state, setState] = useState<StationPublicState | null>(null);
  const [isSolo, setIsSolo] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [soundMuted, setSoundMuted] = useState(() => isSoundMuted());
  const [notice, setNotice] = useState<string | null>(null);
  const [currentRoom, setCurrentRoom] = useState('Poste central');
  const touchVecRef = useRef({ dx: 0, dy: 0 });
  const [nearby, setNearby] = useState<{
    interact: NearbyPrompt | null;
    canReport: boolean;
    killTargetId: string | null;
  }>({ interact: null, canReport: false, killTargetId: null });
  const [openMissionId, setOpenMissionId] = useState<MissionId | null>(null);
  const [openSabotageType, setOpenSabotageType] = useState<Exclude<SabotageType, 'doors'> | null>(null);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerHeight > window.innerWidth && window.innerWidth < 700
      : false
  );
  const prevPhaseRef = useRef<StationPublicState['phase'] | null>(null);
  const soloEngineRef = useRef<SoloStationEngine | null>(null);
  const isSoloRef = useRef(false);
  const positionsHandlerRef = useRef<((tuples: StationPositionTuple[]) => void) | null>(null);

  useEffect(() => {
    isSoloRef.current = isSolo;
  }, [isSolo]);

  useEffect(() => {
    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 700;
      setIsPortraitMobile(portrait);
      if (!portrait) setPortraitDismissed(false);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const applyState = useCallback((next: StationPublicState) => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = next.phase;

    if (next.phase === 'meeting_discuss' && prevPhase !== 'meeting_discuss') {
      soundFx.emergencyAlarm();
    }
    if (next.phase === 'role_reveal' && prevPhase === 'lobby') {
      tryLockLandscape();
    }

    setState(next);
    setServerOffsetMs(next.serverTime - Date.now());
    if (next.phase !== 'playing') {
      setOpenMissionId(null);
      setOpenSabotageType(null);
    }
  }, []);

  const noticeTimerRef = useRef<number | null>(null);

  const flashNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    setNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice(null);
    }, 3400);
  }, []);

  useEffect(() => {
    // Warm-preload map image & Phaser engine in background after menu settles
    const warm = () => {
      const img = new Image();
      img.src = MAP_IMAGE_URL;
      loadPhaserView().catch(() => {});
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const usedIdle = typeof w.requestIdleCallback === 'function';
    const idleId = usedIdle
      ? w.requestIdleCallback!(warm, { timeout: 1500 })
      : window.setTimeout(warm, 900);

    return () => {
      if (usedIdle && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId);
      }
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      soloEngineRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    const socket = getSocket();
    const onState = (next: StationPublicState) => {
      if (!isSoloRef.current) applyState(next);
    };
    const onNotice = (p: { message?: string }) => {
      if (!isSoloRef.current && p?.message) flashNotice(p.message);
    };

    socket.on('station:state', onState);
    socket.on('station:notice', onNotice);

    // Attempt rejoin if online session exists
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const sess = JSON.parse(raw) as { roomCode?: string; playerToken?: string };
        if (sess.roomCode && sess.playerToken) {
          emitAck<StationJoinResponse>('station:rejoin', sess).then((res) => {
            if (!isSoloRef.current && res.ok && res.data) applyState(res.data.state);
            else if (!res.ok) saveStationSession(null);
          });
        }
      }
    } catch {
      // ignore
    }

    return () => {
      socket.off('station:state', onState);
      socket.off('station:notice', onNotice);
    };
  }, [applyState, flashNotice]);

  const updateProfileLocal = (patch: Partial<LocalProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveLocalProfile(next);
      return next;
    });
  };

  const handleStartSolo = (opts: {
    botCount: number;
    saboteurCount: number;
    rolePreference: SoloRolePreference;
  }) => {
    saveStationSession(null);
    if (!soloEngineRef.current) {
      soloEngineRef.current = new SoloStationEngine({
        onState: (next) => applyState(next),
        onPositions: (tuples) => positionsHandlerRef.current?.(tuples),
        onNotice: (msg) => flashNotice(msg),
      });
    }
    setIsSolo(true);
    isSoloRef.current = true;
    prevPhaseRef.current = null;
    setCurrentRoom('Poste central');
    setNearby({ interact: null, canReport: false, killTargetId: null });
    touchVecRef.current.dx = 0;
    touchVecRef.current.dy = 0;
    setOpenMissionId(null);
    setOpenSabotageType(null);
    tryLockLandscape();
    soloEngineRef.current.start({
      name: profile.name.trim() || 'Cosmonaute',
      colorId: profile.colorId,
      skinId: profile.skinId,
      avatar: profile.avatar,
      photoDataUrl: profile.photoDataUrl,
      botCount: opts.botCount,
      saboteurCount: opts.saboteurCount,
      rolePreference: opts.rolePreference,
    });
  };

  const handleCreateRoom = async () => {
    soloEngineRef.current?.stop();
    setIsSolo(false);
    isSoloRef.current = false;
    const res = await emitAck<StationJoinResponse>('station:create', profile);
    if (!res.ok || !res.data) return res.error || 'Création impossible.';
    saveStationSession({ roomCode: res.data.roomCode, playerToken: res.data.playerToken });
    tryLockLandscape();
    applyState(res.data.state);
    return null;
  };

  const handleJoinRoom = async (roomCode: string) => {
    soloEngineRef.current?.stop();
    setIsSolo(false);
    isSoloRef.current = false;
    const res = await emitAck<StationJoinResponse>('station:join', { roomCode, ...profile });
    if (!res.ok || !res.data) return res.error || 'Connexion impossible.';
    saveStationSession({ roomCode: res.data.roomCode, playerToken: res.data.playerToken });
    tryLockLandscape();
    applyState(res.data.state);
    return null;
  };

  const handleLeave = useCallback(async () => {
    if (isSoloRef.current) {
      soloEngineRef.current?.stop();
      setIsSolo(false);
      isSoloRef.current = false;
    } else {
      await emitAck('station:leave');
      saveStationSession(null);
    }
    prevPhaseRef.current = null;
    setState(null);
    setCurrentRoom('Poste central');
    setNearby({ interact: null, canReport: false, killTargetId: null });
    touchVecRef.current.dx = 0;
    touchVecRef.current.dy = 0;
    setOpenMissionId(null);
    setOpenSabotageType(null);
  }, []);

  const handleCloseMission = useCallback(() => setOpenMissionId(null), []);
  const handleCloseSabotage = useCallback(() => setOpenSabotageType(null), []);
  const handleTouchVectorChange = useCallback((dx: number, dy: number) => {
    touchVecRef.current.dx = dx;
    touchVecRef.current.dy = dy;
  }, []);
  const handleTriggerSabotage = useCallback(
    (type: SabotageType) => {
      if (isSoloRef.current) {
        const err = soloEngineRef.current?.triggerSabotage(type);
        if (err) flashNotice(err);
        return;
      }
      emitAck('station:sabotage:trigger', { type }).then((res) => {
        if (!res.ok && res.error) flashNotice(res.error);
      });
    },
    [flashNotice]
  );

  const handleSendInput = useCallback((dx: number, dy: number) => {
    if (isSoloRef.current) {
      soloEngineRef.current?.setInput(dx, dy);
    } else {
      getSocket().emit('station:input', { dx, dy });
    }
  }, []);

  const handleInteract = useCallback(() => {
    if (!nearby.interact) return;
    if (nearby.interact.kind === 'mission' && nearby.interact.missionId) {
      setOpenMissionId(nearby.interact.missionId);
    } else if (nearby.interact.kind === 'sabotage' && nearby.interact.sabotageType) {
      setOpenSabotageType(nearby.interact.sabotageType);
    } else if (nearby.interact.kind === 'emergency') {
      if (isSoloRef.current) {
        const err = soloEngineRef.current?.callEmergency();
        if (err) flashNotice(err);
        return;
      }
      emitAck('station:emergency').then((res) => {
        if (!res.ok && res.error) flashNotice(res.error);
      });
    }
  }, [nearby.interact, flashNotice]);

  const handleReport = useCallback(() => {
    haptic([30, 20, 40]);
    if (isSoloRef.current) {
      const err = soloEngineRef.current?.reportBody();
      if (err) flashNotice(err);
      return;
    }
    emitAck('station:report').then((res) => {
      if (!res.ok && res.error) flashNotice(res.error);
    });
  }, [flashNotice]);

  const handleKill = useCallback(() => {
    if (nearby.killTargetId) haptic(55);
    if (isSoloRef.current) {
      const err = soloEngineRef.current?.attemptKill(nearby.killTargetId || '');
      if (err) flashNotice(err);
      return;
    }
    emitAck('station:kill', { targetId: nearby.killTargetId || '' }).then((res) => {
      if (!res.ok && res.error) flashNotice(res.error);
    });
  }, [nearby.killTargetId, flashNotice]);

  const handleCompleteMission = useCallback(
    async (missionId: MissionId, proof: Record<string, unknown>) => {
      if (isSoloRef.current) {
        return soloEngineRef.current?.completeMission(missionId) || null;
      }
      const res = await emitAck('station:mission:complete', { missionId, proof });
      if (!res.ok) return res.error || 'Validation refusée.';
      return null;
    },
    []
  );

  const handleRepairSabotage = useCallback(async (type: Exclude<SabotageType, 'doors'>) => {
    if (isSoloRef.current) {
      return soloEngineRef.current?.repairSabotage(type) || null;
    }
    const res = await emitAck('station:sabotage:repair', { type });
    if (!res.ok) return res.error || 'Réparation impossible.';
    return null;
  }, []);

  if (!state) {
    return (
      <StationMainMenu
        name={profile.name}
        colorId={profile.colorId}
        skinId={profile.skinId}
        avatar={profile.avatar}
        avatarPhotoUrl={profile.photoDataUrl}
        initialRoomCode={initialRoomCode}
        soundMuted={soundMuted}
        onToggleSound={() => setSoundMuted(toggleSoundMute())}
        onChangeName={(name) => updateProfileLocal({ name })}
        onChangeColor={(colorId) => updateProfileLocal({ colorId })}
        onChangeSkin={(skinId) => updateProfileLocal({ skinId })}
        onChangeAvatar={(avatar) => updateProfileLocal({ avatar })}
        onChangePhoto={(photoDataUrl) => updateProfileLocal({ photoDataUrl })}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onStartSolo={handleStartSolo}
        onBackToPlatform={onBackToPlatform}
      />
    );
  }

  if (state.phase === 'lobby') {
    return (
      <StationLobby
        state={state}
        onUpdateProfile={async (patch) => {
          const res = await emitAck('station:profile', patch);
          if (!res.ok) return res.error || 'Modification refusée.';
          updateProfileLocal({
            ...(patch.colorId ? { colorId: patch.colorId } : {}),
            ...(patch.skinId ? { skinId: patch.skinId } : {}),
            ...(patch.avatar ? { avatar: patch.avatar } : {}),
            ...(patch.photoDataUrl !== undefined
              ? { photoDataUrl: patch.photoDataUrl ?? undefined }
              : {}),
          });
          return null;
        }}
        onToggleReady={() => emitAck('station:ready')}
        onUpdateSettings={(patch: Partial<StationSettings>) => emitAck('station:settings', patch)}
        onAddBot={() => emitAck('station:add-bot')}
        onRemoveBot={(botId) => emitAck('station:remove-bot', { botId })}
        onStartGame={async () => {
          const res = await emitAck('station:start');
          return res.ok ? null : res.error || 'Impossible de démarrer.';
        }}
        onLeave={handleLeave}
      />
    );
  }

  if (state.phase === 'game_over') {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-[#0B1024]" />}>
        <StationEndScreen
          state={state}
          onReplay={() => {
            setCurrentRoom('Poste central');
            setNearby({ interact: null, canReport: false, killTargetId: null });
            touchVecRef.current.dx = 0;
            touchVecRef.current.dy = 0;
            if (isSolo) soloEngineRef.current?.replay();
            else emitAck('station:start');
          }}
          onReturnLobby={() => {
            if (isSolo) handleLeave();
            else emitAck('station:return-lobby');
          }}
          onLeave={handleLeave}
        />
      </Suspense>
    );
  }

  const isMeeting =
    state.phase === 'meeting_discuss' ||
    state.phase === 'meeting_vote' ||
    state.phase === 'meeting_result';
  const me = state.players.find((p) => p.id === state.myPlayerId);
  const sabAllies =
    state.myRole === 'saboteur'
      ? state.players.filter((p) => p.role === 'saboteur' && p.id !== state.myPlayerId)
      : [];

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-[#0B1024]">
      <Suspense
        fallback={
          <div className="absolute inset-0 bg-[#0B1024] flex items-center justify-center text-sm text-slate-300">
            Initialisation de la station...
          </div>
        }
      >
        <StationPhaserView
          state={state}
          modalOpen={Boolean(openMissionId || openSabotageType || isMeeting || state.phase === 'role_reveal')}
          touchVecRef={touchVecRef}
          isSolo={isSolo}
          positionsHandlerRef={positionsHandlerRef}
          onSendInput={handleSendInput}
          onNearbyChange={setNearby}
          onRoomChange={setCurrentRoom}
          onInteractKey={handleInteract}
          onReportKey={handleReport}
          onKillKey={handleKill}
        />
      </Suspense>

      {state.phase === 'playing' && (
        <StationHud
          state={state}
          serverOffsetMs={serverOffsetMs}
          currentRoom={currentRoom}
          interactPrompt={nearby.interact}
          canReport={nearby.canReport}
          killTargetId={nearby.killTargetId}
          onInteract={handleInteract}
          onReport={handleReport}
          onKill={handleKill}
          onTriggerSabotage={handleTriggerSabotage}
          onTouchVectorChange={handleTouchVectorChange}
          onLeave={handleLeave}
        />
      )}

      {/* Brief Dramatic Role Reveal Overlay */}
      {state.phase === 'role_reveal' && (
        <StationRoleRevealBanner
          isSolo={isSolo}
          playerCount={state.players.length}
          myRole={state.myRole}
          me={me}
          sabAllies={sabAllies}
        />
      )}

      {/* Cinematic Phase Transition Banner */}
      {state.phase === 'playing' && (
        <PhaseBanner phaseKey={`st-play-${state.phase}`} label="À vos missions !" accent="#34D399" durationMs={1100} />
      )}
      {state.phase === 'meeting_discuss' && (
        <PhaseBanner phaseKey="st-discuss" label="RÉUNION D’URGENCE !" accent="#FACC15" durationMs={1300} />
      )}
      {state.phase === 'meeting_vote' && (
        <PhaseBanner phaseKey="st-vote" label="À VOTER !" accent="#FF6B57" durationMs={1200} />
      )}
      {state.phase === 'meeting_result' && (
        <PhaseBanner phaseKey="st-result" label="VERDICT !" accent="#38BDF8" durationMs={1200} />
      )}

      {/* Mission Mini-Game Modal */}
      {openMissionId && (
        <Suspense fallback={null}>
          <MissionModal
            missionId={openMissionId}
            isSaboteur={state.myRole === 'saboteur'}
            completedCount={state.myMissions.filter((m) => m.completed).length}
            onClose={handleCloseMission}
            onComplete={handleCompleteMission}
          />
        </Suspense>
      )}

      {/* Sabotage Repair Modal */}
      {openSabotageType && (
        <Suspense fallback={null}>
          <SabotageRepairModal
            type={openSabotageType}
            onClose={handleCloseSabotage}
            onRepair={handleRepairSabotage}
          />
        </Suspense>
      )}

      {/* Meeting & Vote Modal */}
      {isMeeting && (
        <Suspense fallback={null}>
          <StationMeetingModal
            state={state}
            serverOffsetMs={serverOffsetMs}
            onSendChat={async (text) => {
              if (isSolo) return soloEngineRef.current?.sendChat(text) || null;
              const res = await emitAck('station:chat', { text });
              return res.ok ? null : res.error || 'Envoi impossible.';
            }}
            onVote={async (targetId) => {
              if (isSolo) return soloEngineRef.current?.castVote(targetId) || null;
              const res = await emitAck('station:vote', { targetId });
              return res.ok ? null : res.error || 'Vote refusé.';
            }}
            onSkipDiscussion={() => {
              if (isSolo) soloEngineRef.current?.skipDiscussion();
              else emitAck('station:skip-discussion');
            }}
          />
        </Suspense>
      )}

      {/* Mobile Portrait → Landscape Guidance Overlay */}
      {isPortraitMobile && !portraitDismissed && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#070A16]/97 p-6 text-center">
          <div className="max-w-xs space-y-4">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#171B30] border-2 border-[#38BDF8] flex items-center justify-center">
              <RotateCw className="w-8 h-8 text-[#38BDF8] animate-pulse" />
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white">
              Tourne ton téléphone
            </h2>
            <p className="text-sm text-slate-300">
              Station Zéro se joue à l’horizontale pour mieux voir la carte et les commandes.
            </p>
            <button
              type="button"
              onClick={() => {
                tryLockLandscape();
                setPortraitDismissed(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#202540] hover:bg-[#2E365C] border border-[#2C3354] text-xs font-bold text-slate-200"
            >
              Continuer quand même
            </button>
          </div>
        </div>
      )}

      {/* Toast Notice */}
      {notice && (
        <div className="pointer-events-none fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-[#171B30] border-2 border-[#FACC15]/70 text-xs sm:text-sm font-bold text-white shadow-2xl max-w-[90vw] text-center">
          {notice}
        </div>
      )}
    </div>
  );
}

interface RoleRevealBannerProps {
  isSolo: boolean;
  playerCount: number;
  myRole: StationPublicState['myRole'];
  me: StationPublicState['players'][number] | undefined;
  sabAllies: StationPublicState['players'];
}

function StationRoleRevealBanner({
  isSolo,
  playerCount,
  myRole,
  me,
  sabAllies,
}: RoleRevealBannerProps) {
  const isSab = myRole === 'saboteur';

  useEffect(() => {
    const t = window.setTimeout(() => soundFx.roleReveal(isSab), 120);
    return () => window.clearTimeout(t);
  }, [isSab]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070A16] p-6 text-center overflow-hidden">
      {/* Colored atmospheric reveal beam */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1.15 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute inset-0"
        style={{
          background: isSab
            ? 'radial-gradient(circle at center, rgba(255,107,87,0.28) 0%, rgba(7,10,22,0) 64%)'
            : 'radial-gradient(circle at center, rgba(52,211,153,0.24) 0%, rgba(7,10,22,0) 64%)',
        }}
      />

      {/* Quick horizontal shutter doors opening after a brief beat */}
      <motion.div
        aria-hidden="true"
        initial={{ y: '0%' }}
        animate={{ y: '-102%' }}
        transition={{ duration: 0.52, delay: 0.28, ease: [0.76, 0, 0.24, 1] }}
        className="pointer-events-none fixed inset-x-0 top-0 h-1/2 bg-[#04060E] border-b border-white/10 z-20"
      />
      <motion.div
        aria-hidden="true"
        initial={{ y: '0%' }}
        animate={{ y: '102%' }}
        transition={{ duration: 0.52, delay: 0.28, ease: [0.76, 0, 0.24, 1] }}
        className="pointer-events-none fixed inset-x-0 bottom-0 h-1/2 bg-[#04060E] border-t border-white/10 z-20"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.86 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.32, duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 space-y-3 flex flex-col items-center"
      >
        {me && (
          <div
            className={`animate-squash-pop p-2 rounded-full ${
              isSab
                ? 'ring-4 ring-[#FF6B57]/75 bg-[#3A1E26]/65 shadow-[0_0_36px_rgba(255,107,87,0.4)]'
                : 'ring-4 ring-[#34D399]/75 bg-[#0F2F2A]/65 shadow-[0_0_36px_rgba(52,211,153,0.35)]'
            }`}
          >
            <AstronautAvatar
              colorId={me.colorId}
              skinId={me.skinId}
              avatar={me.avatar}
              avatarPhotoUrl={me.avatarPhotoUrl}
              size={96}
            />
          </div>
        )}
        <p className="text-xs sm:text-sm font-semibold text-slate-300">
          {isSolo ? `Partie Solo (${playerCount} joueurs) · Ton rôle` : 'Ton rôle secret pour cette partie'}
        </p>
        <h1
          className={`font-display text-4xl sm:text-6xl font-extrabold tracking-tight ${
            isSab ? 'text-[#FF6B57]' : 'text-[#34D399]'
          }`}
        >
          {isSab ? 'Saboteur' : 'Villageois'}
        </h1>
        <p className="text-xs sm:text-base text-slate-200 max-w-md mx-auto">
          {isSab
            ? 'Simule des missions, sabote la station et élimine discrètement les villageois.'
            : 'Termine toutes tes missions avec l’équipe et démasque les saboteurs.'}
        </p>
        {sabAllies.length > 0 && (
          <div className="flex flex-col items-center gap-1.5 pt-2">
            <p className="text-[11px] font-bold text-[#FF8270]">
              Allié{sabAllies.length > 1 ? 's' : ''} saboteur{sabAllies.length > 1 ? 's' : ''} :
            </p>
            <div className="flex items-center gap-3">
              {sabAllies.map((a) => (
                <div key={a.id} className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#3A1E26] border border-[#FF6B57]/60">
                  <AstronautAvatar
                    colorId={a.colorId}
                    skinId={a.skinId}
                    avatar={a.avatar}
                    avatarPhotoUrl={a.avatarPhotoUrl}
                    size={28}
                  />
                  <span className="text-xs font-bold text-white">{a.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
