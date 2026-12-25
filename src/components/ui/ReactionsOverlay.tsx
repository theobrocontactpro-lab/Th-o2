import { useEffect, useState } from 'react';
import { Smile } from 'lucide-react';
import type { ReactionEvent } from '../../shared/types';
import { REACTION_EMOJIS } from '../../shared/constants';
import { getSocket, emitAck } from '../../lib/socket';

interface ReactionsOverlayProps {
  /** Place floating trigger slightly higher when mobile sticky action bar is present */
  offsetBottom?: boolean;
  /** Hide the trigger bar on TV spectator screens (only show floating emojis) */
  displayOnly?: boolean;
}

export function ReactionsOverlay({ offsetBottom = false, displayOnly = false }: ReactionsOverlayProps) {
  const [floating, setFloating] = useState<ReactionEvent[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    const timeouts = new Set<number>();

    const onReaction = (event: ReactionEvent) => {
      if (!event?.id || !event?.emoji) return;
      setFloating((prev) => {
        const next = prev.length >= 24 ? prev.slice(prev.length - 23) : prev;
        return [...next, event];
      });
      const tid = window.setTimeout(() => {
        timeouts.delete(tid);
        setFloating((prev) => prev.filter((item) => item.id !== event.id));
      }, 2450);
      timeouts.add(tid);
    };

    socket.on('room:reaction', onReaction);
    return () => {
      socket.off('room:reaction', onReaction);
      for (const tid of timeouts) window.clearTimeout(tid);
      timeouts.clear();
    };
  }, []);

  const send = (emoji: string) => {
    emitAck('room:reaction', { emoji });
  };

  return (
    <>
      {/* Pure CSS GPU-accelerated floating emoji stream */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
      >
        {floating.map((rx) => (
          <div
            key={rx.id}
            className="animate-reaction-float absolute bottom-20 flex flex-col items-center gap-0.5 will-change-transform"
            style={{ left: `${rx.x}%` }}
          >
            <span className="text-4xl sm:text-5xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)] select-none">
              {rx.emoji}
            </span>
            <span
              className="rounded-full bg-[#0E101E]/85 px-2 py-0.5 text-[10px] font-bold text-white shadow"
              style={{ borderBottom: `2px solid ${rx.playerColor}` }}
            >
              {rx.playerName}
            </span>
          </div>
        ))}
      </div>

      {/* Compact thumb-friendly reaction picker */}
      {!displayOnly && (
        <div
          className={`fixed right-3 z-40 flex items-center gap-1.5 ${
            offsetBottom
              ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5'
              : 'bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:bottom-5'
          }`}
        >
          {open && (
            <div className="flex items-center gap-1 rounded-full border border-[#2C3354] bg-[#171B30]/95 px-2 py-1.5 shadow-2xl backdrop-blur-md">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => send(emoji)}
                  aria-label={`Envoyer ${emoji}`}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition hover:bg-[#202540] active:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Fermer les réactions' : 'Réagir avec un émoji'}
            title="Réactions en direct"
            className={`flex h-12 w-12 items-center justify-center rounded-full border shadow-xl transition active:scale-95 ${
              open
                ? 'border-[#FF6B57] bg-[#FF6B57] text-[#0E101E]'
                : 'border-[#2C3354] bg-[#171B30]/95 text-[#F5B841] hover:border-[#F5B841]/60 backdrop-blur-md'
            }`}
          >
            <Smile className="h-5 w-5" />
          </button>
        </div>
      )}
    </>
  );
}
