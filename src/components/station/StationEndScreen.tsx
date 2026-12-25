import { RotateCcw, Home } from 'lucide-react';
import type { StationPublicState } from '../../shared/station/types';
import { AstronautAvatar } from './AstronautAvatar';

interface StationEndScreenProps {
  state: StationPublicState;
  onReturnLobby: () => void;
  onReplay: () => void;
  onLeave: () => void;
}

export function StationEndScreen({
  state,
  onReturnLobby,
  onReplay,
  onLeave,
}: StationEndScreenProps) {
  const victory = state.victory;
  const isHost = state.hostId === state.myPlayerId;
  const villagerWin = victory?.winner === 'villager';

  return (
    <div className="min-h-dvh w-full bg-[#0B1024] text-white flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-4xl rounded-3xl bg-[#171B30] border-2 border-[#2C3354] p-6 sm:p-8 space-y-6 shadow-2xl text-center">
        <div className="space-y-2">
          <p className={`text-sm font-bold ${villagerWin ? 'text-[#34D399]' : 'text-[#FF6B57]'}`}>
            Fin de la partie
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white">
            {villagerWin ? 'Victoire des Villageois !' : 'Victoire des Saboteurs !'}
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
            {victory?.reasonText}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {state.players.map((p) => {
            const isSab = p.role === 'saboteur';
            return (
              <div
                key={p.id}
                className={`rounded-2xl p-3 border-2 flex flex-col items-center gap-1.5 ${
                  isSab
                    ? 'bg-[#3A1E26]/65 border-[#FF6B57]'
                    : 'bg-[#0B1024] border-[#34D399]/60'
                }`}
              >
                <AstronautAvatar
                  colorId={p.colorId}
                  skinId={p.skinId}
                  avatar={p.avatar}
                  avatarPhotoUrl={p.avatarPhotoUrl}
                  size={60}
                  fallen={!p.alive}
                />
                <p className="font-bold text-sm text-white truncate max-w-full">{p.name}</p>
                <p className={`text-xs font-semibold ${isSab ? 'text-[#FF8270]' : 'text-[#34D399]'}`}>
                  {isSab ? 'Saboteur' : 'Villageois'} {!p.alive ? '· Éliminé' : ''}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {isHost && (
            <>
              <button
                type="button"
                onClick={onReplay}
                className="min-h-[50px] px-6 rounded-2xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0B1024] font-extrabold text-sm flex items-center gap-2 transition"
              >
                <RotateCcw className="w-4 h-4" />
                Rejouer immédiatement
              </button>
              <button
                type="button"
                onClick={onReturnLobby}
                className="min-h-[50px] px-6 rounded-2xl bg-[#202540] hover:bg-[#2F3861] text-white font-bold text-sm flex items-center gap-2 transition"
              >
                <Home className="w-4 h-4" />
                Retour au salon
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="min-h-[50px] px-5 rounded-2xl bg-[#0B1024] border border-[#2C3354] text-slate-300 font-semibold text-sm"
          >
            Menu principal
          </button>
        </div>
      </div>
    </div>
  );
}
