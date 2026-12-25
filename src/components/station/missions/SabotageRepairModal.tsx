import { useState } from 'react';
import { motion } from 'framer-motion';
import { Wrench, X } from 'lucide-react';
import { soundFx } from '../../../lib/sound';
import type { SabotageType } from '../../../shared/station/types';

interface SabotageRepairModalProps {
  type: Exclude<SabotageType, 'doors'>;
  onClose: () => void;
  onRepair: (type: Exclude<SabotageType, 'doors'>) => Promise<string | null>;
}

export function SabotageRepairModal({ type, onClose, onRepair }: SabotageRepairModalProps) {
  const [switches, setSwitches] = useState([false, true, false, false, true]);
  const [reactorCode] = useState(() =>
    String(Math.floor(100 + Math.random() * 899))
  );
  const [entered, setEntered] = useState('');
  const [dial, setDial] = useState(18);
  const [targetFreq] = useState(() => Math.floor(32 + Math.random() * 54));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    soundFx.missionDone();
    const err = await onRepair(type);
    setBusy(false);
    if (err) setError(err);
    else onClose();
  };

  const toggleSwitch = (idx: number) => {
    soundFx.pop();
    const next = switches.map((v, i) => (i === idx ? !v : v));
    setSwitches(next);
    if (next.every(Boolean)) finish();
  };

  const pressDigit = (d: string) => {
    soundFx.tick();
    const next = (entered + d).slice(0, 3);
    setEntered(next);
    if (next === reactorCode) finish();
    else if (next.length === 3) setTimeout(() => setEntered(''), 250);
  };

  const updateDial = (v: number) => {
    setDial(v);
    if (Math.abs(v - targetFreq) <= 3) finish();
  };

  const freqDiff = Math.abs(dial - targetFreq);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#070A16]/92">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-md max-h-[94dvh] rounded-3xl bg-gradient-to-b from-[#2A1820] to-[#121528] border-2 border-[#EF4444]/75 shadow-[0_24px_64px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col"
      >
        {/* Hazard stripe top bar */}
        <div
          className="h-3 w-full shrink-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-45deg, #EF4444, #EF4444 12px, #111827 12px, #111827 24px)',
          }}
        />

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold text-[#FCA5A5] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" />
                Réparation d’urgence
              </p>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white mt-0.5">
                {type === 'lights'
                  ? 'Panneau électrique'
                  : type === 'reactor'
                    ? 'Stabilisation du Réacteur'
                    : 'Rétablir les communications'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-[#0B1024]/80 hover:bg-[#EF4444] text-slate-300 hover:text-white flex items-center justify-center border border-[#39436D]"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-2xl bg-[#0A0E1F] border-2 border-[#39436D]/60 p-4 shadow-inner">
            {type === 'lights' && (
              <div className="space-y-3.5">
                <p className="text-xs sm:text-sm text-slate-300 text-center">
                  Active les 5 disjoncteurs vers le vert pour rallumer la station.
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {switches.map((on, i) => (
                    <button
                      key={i}
                      type="button"
                      disabled={busy}
                      onClick={() => toggleSwitch(i)}
                      className={`h-24 rounded-2xl border-2 flex flex-col items-center justify-between p-2 transition-all active:scale-95 ${
                        on
                          ? 'bg-gradient-to-b from-[#34D399] to-[#15803D] border-white text-[#0B1024] shadow-[0_0_16px_rgba(52,211,153,0.45)]'
                          : 'bg-gradient-to-b from-[#1E253E] to-[#0E1324] border-[#334155] text-slate-400'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full ${
                          on ? 'bg-white' : 'bg-[#EF4444]/80'
                        }`}
                      />
                      <span className="font-extrabold text-[11px]">{on ? 'ON' : 'OFF'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {type === 'reactor' && (
              <div className="space-y-3 text-center">
                <p className="text-xs sm:text-sm text-slate-300">
                  Saisis le code d’arrêt :{' '}
                  <strong className="font-mono text-base text-[#FACC15] bg-[#1E293B] px-2 py-0.5 rounded-lg">
                    {reactorCode}
                  </strong>
                </p>
                <div className="h-11 rounded-xl bg-[#050814] border-2 border-[#EF4444]/70 flex items-center justify-center font-mono text-2xl font-bold tracking-[0.45em] text-[#34D399]">
                  {entered || '---'}
                </div>
                <div className="grid grid-cols-3 gap-2 max-w-[236px] mx-auto">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={busy}
                      onClick={() => pressDigit(d)}
                      className={`h-11 rounded-xl bg-gradient-to-b from-[#2A3358] to-[#171C30] hover:from-[#EF4444] hover:to-[#B91C1C] border border-[#3E4B78] font-bold text-white transition active:scale-95 ${
                        d === '0' ? 'col-start-2' : ''
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {type === 'comms' && (
              <div className="space-y-4 text-center">
                <p className="text-xs sm:text-sm text-slate-300">
                  Aligne la fréquence radio sur{' '}
                  <strong className="font-mono text-[#A78BFA]">{targetFreq} MHz</strong>.
                </p>
                {/* Live oscilloscope bars */}
                <div className="h-16 rounded-xl bg-[#050814] border border-[#39436D] flex items-center justify-center gap-1.5 px-4 overflow-hidden">
                  {Array.from({ length: 14 }).map((_, i) => {
                    const jitter = Math.min(1, freqDiff / 35);
                    const h = 14 + Math.abs(Math.sin(i * 0.9 + dial * 0.25)) * (38 * (0.25 + jitter * 0.75));
                    return (
                      <div
                        key={i}
                        className="w-2 rounded-full transition-all duration-75"
                        style={{
                          height: `${h}px`,
                          backgroundColor: freqDiff <= 6 ? '#34D399' : '#A78BFA',
                        }}
                      />
                    );
                  })}
                </div>
                <div className="font-mono text-2xl font-extrabold text-white tabular-nums">
                  {dial} MHz
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={dial}
                  onChange={(e) => updateDial(Number(e.target.value))}
                  className="w-full accent-[#8B5CF6]"
                />
              </div>
            )}
          </div>

          {error && <p className="text-xs text-[#FB7185] text-center font-semibold">{error}</p>}
        </div>
      </motion.div>
    </div>
  );
}
