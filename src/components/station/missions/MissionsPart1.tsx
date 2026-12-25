import { useEffect, useMemo, useRef, useState } from 'react';
import { soundFx } from '../../../lib/sound';
import type { MissionId } from '../../../shared/station/types';

export interface MissionPlayProps {
  onWin: (proof: Record<string, unknown>) => void;
  onError?: () => void;
}

// 01. Relier les câbles
function M01Cables({ onWin, onError }: MissionPlayProps) {
  const colors = ['#E5484D', '#3B82F6', '#FACC15', '#22C55E'];
  const rightOrder = useMemo(() => [2, 0, 3, 1], []);
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [links, setLinks] = useState<Record<number, number>>({});
  const [sparkRow, setSparkRow] = useState<number | null>(null);
  const sparkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sparkTimerRef.current !== null) window.clearTimeout(sparkTimerRef.current);
    };
  }, []);

  const pickRight = (rIdx: number) => {
    if (selectedLeft === null) return;
    const expectedColor = rightOrder[rIdx];
    if (selectedLeft === expectedColor) {
      soundFx.sparkSnap();
      setSparkRow(rIdx);
      if (sparkTimerRef.current !== null) window.clearTimeout(sparkTimerRef.current);
      sparkTimerRef.current = window.setTimeout(() => {
        sparkTimerRef.current = null;
        setSparkRow((cur) => (cur === rIdx ? null : cur));
      }, 320);
      const next = { ...links, [selectedLeft]: rIdx };
      setLinks(next);
      setSelectedLeft(null);
      if (Object.keys(next).length === colors.length) {
        setTimeout(() => onWin({ links: Object.keys(next).length }), 220);
      }
    } else {
      onError?.();
      setSelectedLeft(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative flex justify-between items-center gap-8 px-4 py-3 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {Object.entries(links).map(([lStr, rIdx]) => {
            const l = Number(lStr);
            const y1 = 34 + l * 60;
            const y2 = 34 + rIdx * 60;
            return (
              <line
                key={l}
                x1="20%"
                y1={y1}
                x2="80%"
                y2={y2}
                stroke={colors[l]}
                strokeWidth="10"
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        <div className="flex flex-col gap-4 z-10">
          {colors.map((hex, i) => (
            <button
              key={i}
              type="button"
              onClick={() => links[i] === undefined && setSelectedLeft(i)}
              className={`w-16 h-11 rounded-xl border-2 transition ${
                selectedLeft === i ? 'border-white scale-105' : 'border-[#0E101E]'
              } ${links[i] !== undefined ? 'opacity-65' : ''}`}
              style={{ backgroundColor: hex }}
              aria-label={`Borne gauche ${i + 1}`}
            />
          ))}
        </div>
        <div className="flex flex-col gap-4 z-10">
          {rightOrder.map((colorIdx, rIdx) => (
            <button
              key={rIdx}
              type="button"
              onClick={() => pickRight(rIdx)}
              className="relative w-16 h-11 rounded-xl border-2 border-[#0E101E] transition hover:scale-105"
              style={{ backgroundColor: colors[colorIdx] }}
              aria-label={`Borne droite ${rIdx + 1}`}
            >
              {sparkRow === rIdx && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-3 top-1/2 -translate-y-1/2 text-lg animate-ping"
                >
                  ⚡
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-400 text-center tabular-nums">
        {Object.keys(links).length} / 4 câbles connectés
      </p>
    </div>
  );
}

// 02. Nettoyer le filtre
function M02Filtre({ onWin }: MissionPlayProps) {
  const [dirty, setDirty] = useState<boolean[]>(() => Array(16).fill(true));
  const cleaning = useRef(false);
  const wonRef = useRef(false);
  const cleaned = dirty.filter((d) => !d).length;

  useEffect(() => {
    if (cleaned < 16 || wonRef.current) return;
    wonRef.current = true;
    const t = window.setTimeout(() => onWin({ scrubbed: 16 }), 180);
    return () => window.clearTimeout(t);
  }, [cleaned, onWin]);

  const scrub = (idx: number) => {
    setDirty((prev) => {
      if (!prev[idx]) return prev;
      const next = [...prev];
      next[idx] = false;
      return next;
    });
  };
  return (
    <div
      className="space-y-4 select-none"
      onPointerDown={() => (cleaning.current = true)}
      onPointerUp={() => (cleaning.current = false)}
      onPointerLeave={() => (cleaning.current = false)}
    >
      <div className="grid grid-cols-4 gap-2.5 p-4 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        {dirty.map((isDirty, i) => (
          <button
            key={i}
            type="button"
            onPointerDown={() => scrub(i)}
            onPointerEnter={() => cleaning.current && scrub(i)}
            className={`h-14 rounded-xl border-2 transition-all ${
              isDirty
                ? 'bg-[#3B332B] border-[#57493E] shadow-inner'
                : 'bg-[#22C55E]/20 border-[#22C55E]/60'
            }`}
          >
            {isDirty ? '•••' : '✓'}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-400 text-center tabular-nums">
        Frotte ou clique chaque zone ({cleaned}/16 propres)
      </p>
    </div>
  );
}

// 03. Réparer le circuit
function M03Circuit({ onWin, onError }: MissionPlayProps) {
  const items = [
    { id: 'A', label: 'Condo', color: '#38BDF8' },
    { id: 'B', label: 'Diode', color: '#F5B841' },
    { id: 'C', label: 'Puce', color: '#A78BFA' },
    { id: 'D', label: 'Relais', color: '#34D399' },
  ];
  const [selected, setSelected] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Record<string, boolean>>({});
  const slots = useMemo(() => ['C', 'A', 'D', 'B'], []);

  const drop = (slotId: string) => {
    if (selected !== slotId) {
      if (selected !== null) onError?.();
      setSelected(null);
      return;
    }
    const next = { ...placed, [slotId]: true };
    setPlaced(next);
    setSelected(null);
    if (Object.keys(next).length === 4) {
      setTimeout(() => onWin({ circuit: 4 }), 200);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        {slots.map((sid) => {
          const item = items.find((i) => i.id === sid)!;
          const ok = placed[sid];
          return (
            <button
              key={sid}
              type="button"
              onClick={() => !ok && drop(sid)}
              className={`h-16 rounded-xl border-2 border-dashed text-sm font-bold transition ${
                ok
                  ? 'border-[#34D399] bg-[#34D399]/20 text-white'
                  : 'border-[#3E4875] text-slate-400 hover:border-white'
              }`}
            >
              {ok ? `✓ ${item.label}` : `Emplacement ${item.label}`}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            disabled={placed[it.id]}
            onClick={() => setSelected(it.id)}
            className={`px-4 py-2.5 rounded-xl font-bold text-sm text-[#0B1024] transition ${
              placed[it.id] ? 'opacity-30' : selected === it.id ? 'ring-2 ring-white scale-105' : ''
            }`}
            style={{ backgroundColor: it.color }}
          >
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// 04. Ajuster la pression
function M04Pression({ onWin }: MissionPlayProps) {
  const targets = useMemo(() => [4, 7, 3], []);
  const [vals, setVals] = useState([1, 2, 8]);

  const setOne = (idx: number, v: number) => {
    const next = vals.map((cur, i) => (i === idx ? v : cur));
    setVals(next);
    if (next.every((val, i) => val === targets[i])) {
      setTimeout(() => onWin({ valves: next }), 200);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {vals.map((v, i) => {
          const hit = v === targets[i];
          return (
            <div key={i} className="p-3 rounded-2xl bg-[#0B1024] border border-[#2C3354] text-center space-y-2">
              <div className="text-xs text-slate-400">Cible : <strong className="text-[#F5B841] tabular-nums">{targets[i]} bar</strong></div>
              <div className={`text-2xl font-display font-bold tabular-nums ${hit ? 'text-[#34D399]' : 'text-white'}`}>
                {v}
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setOne(i, Math.max(0, v - 1))}
                  className="w-10 h-10 rounded-xl bg-[#202540] hover:bg-[#2E365C] font-bold text-lg"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => setOne(i, Math.min(10, v + 1))}
                  className="w-10 h-10 rounded-xl bg-[#202540] hover:bg-[#2E365C] font-bold text-lg"
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 05. Rediriger l'énergie (rotate 4 inline pipe segments to all horizontal)
function M05Energie({ onWin }: MissionPlayProps) {
  const [rot, setRot] = useState([1, 2, 1, 3]);
  const turn = (idx: number) => {
    const next = rot.map((r, i) => (i === idx ? (r + 1) % 4 : r));
    setRot(next);
    if (next.every((r) => r % 2 === 0)) {
      setTimeout(() => onWin({ energy: next }), 220);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-2 p-5 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        <span className="text-xs font-bold text-[#F5B841]">SRC</span>
        {rot.map((r, i) => {
          const aligned = r % 2 === 0;
          return (
            <button
              key={i}
              type="button"
              onClick={() => turn(i)}
              className={`w-14 h-14 rounded-xl border-2 flex items-center justify-center transition ${
                aligned ? 'border-[#34D399] bg-[#34D399]/15' : 'border-[#3E4875] bg-[#171B30]'
              }`}
              aria-label={`Segment ${i + 1}`}
            >
              <div
                className={`w-10 h-3 rounded-full transition-transform duration-150 ${
                  aligned ? 'bg-[#34D399]' : 'bg-[#F5B841]'
                }`}
                style={{ transform: `rotate(${r * 90}deg)` }}
              />
            </button>
          );
        })}
        <span className="text-xs font-bold text-[#34D399]">OUT</span>
      </div>
      <p className="text-xs text-slate-400 text-center">Clique sur chaque conduit pour l’aligner à l’horizontale.</p>
    </div>
  );
}

// 06. Scanner médical
function M06Scanner({ onWin }: MissionPlayProps) {
  const [pct, setPct] = useState(0);
  const [holding, setHolding] = useState(false);
  const wonRef = useRef(false);
  const isDone = pct >= 100;

  useEffect(() => {
    if (!holding || isDone) return;
    const t = window.setInterval(() => {
      setPct((p) => Math.min(100, p + 4));
    }, 95);
    return () => window.clearInterval(t);
  }, [holding, isDone]);

  useEffect(() => {
    if (!isDone || wonRef.current) return;
    wonRef.current = true;
    setHolding(false);
    const t = window.setTimeout(() => onWin({ scan: 100 }), 180);
    return () => window.clearTimeout(t);
  }, [isDone, onWin]);

  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto w-36 h-36 rounded-3xl bg-[#0B1024] border-2 border-[#06B6D4] flex flex-col items-center justify-center relative overflow-hidden">
        <div
          className="absolute inset-x-0 bottom-0 bg-[#06B6D4]/30 transition-all duration-100"
          style={{ height: `${pct}%` }}
        />
        <span className="relative z-10 font-display text-3xl font-extrabold tabular-nums text-white">
          {pct}%
        </span>
        <span className="relative z-10 text-xs text-cyan-200 mt-1">Signes vitaux</span>
      </div>
      <button
        type="button"
        onPointerDown={() => setHolding(true)}
        onPointerUp={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)}
        className="w-full min-h-[52px] rounded-2xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0B1024] font-extrabold select-none active:scale-[0.98]"
      >
        {holding ? 'Scan en cours...' : 'Maintenir pour scanner'}
      </button>
    </div>
  );
}

// 07. Classer les échantillons
function M07Echantillons({ onWin, onError }: MissionPlayProps) {
  const vials = [
    { id: 'azur', label: 'Azote', color: '#38BDF8' },
    { id: 'bio', label: 'Chlorophylle', color: '#22C55E' },
    { id: 'plasma', label: 'Plasma', color: '#EC4899' },
  ];
  const [picked, setPicked] = useState<string | null>(null);
  const [matched, setMatched] = useState<Record<string, boolean>>({});
  const labels = useMemo(() => ['plasma', 'azur', 'bio'], []);

  const chooseLabel = (id: string) => {
    if (picked !== id) {
      if (picked !== null) onError?.();
      setPicked(null);
      return;
    }
    const next = { ...matched, [id]: true };
    setMatched(next);
    setPicked(null);
    if (Object.keys(next).length === 3) setTimeout(() => onWin({ samples: 3 }), 180);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-center gap-4">
        {vials.map((v) => (
          <button
            key={v.id}
            type="button"
            disabled={matched[v.id]}
            onClick={() => setPicked(v.id)}
            className={`w-16 h-24 rounded-2xl border-2 transition ${
              matched[v.id] ? 'opacity-25' : picked === v.id ? 'border-white scale-105' : 'border-[#2C3354]'
            }`}
            style={{ backgroundColor: v.color }}
            aria-label={v.label}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {labels.map((lid) => {
          const v = vials.find((x) => x.id === lid)!;
          return (
            <button
              key={lid}
              type="button"
              disabled={matched[lid]}
              onClick={() => chooseLabel(lid)}
              className={`min-h-[48px] rounded-xl border font-semibold text-xs ${
                matched[lid]
                  ? 'border-[#34D399] bg-[#34D399]/20 text-emerald-200'
                  : 'border-[#2C3354] bg-[#0B1024] text-slate-200 hover:border-white'
              }`}
            >
              {matched[lid] ? `✓ ${v.label}` : v.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 08. Désinfecter les surfaces (click 1 -> 6 in order)
function M08Desinfecter({ onWin, onError }: MissionPlayProps) {
  const order = useMemo(() => [4, 1, 6, 2, 5, 3], []);
  const [nextNum, setNextNum] = useState(1);

  const clickSpot = (n: number) => {
    if (n !== nextNum) {
      onError?.();
      return;
    }
    if (n === 6) {
      setNextNum(7);
      setTimeout(() => onWin({ sanitized: 6 }), 180);
    } else {
      setNextNum(n + 1);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3 p-4 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        {order.map((n) => {
          const done = n < nextNum;
          return (
            <button
              key={n}
              type="button"
              onClick={() => clickSpot(n)}
              className={`h-16 rounded-2xl font-display text-xl font-extrabold border-2 transition ${
                done
                  ? 'bg-[#34D399]/20 border-[#34D399] text-[#34D399]'
                  : 'bg-[#1E293B] border-[#38BDF8]/50 text-white hover:scale-105'
              }`}
            >
              {done ? '✓' : n}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-slate-400 text-center tabular-nums">
        Prochaine zone à nettoyer : <strong className="text-white">{Math.min(6, nextNum)}</strong>
      </p>
    </div>
  );
}

// 09. Préparer les analyses
function M09Analyses({ onWin, onError }: MissionPlayProps) {
  const target = { r: 2, b: 1, g: 2 };
  const [mix, setMix] = useState({ r: 0, b: 0, g: 0 });
  const add = (k: 'r' | 'b' | 'g') => {
    const next = { ...mix, [k]: mix[k] + 1 };
    setMix(next);
    if (next.r === target.r && next.b === target.b && next.g === target.g) {
      setTimeout(() => onWin({ mix: next }), 200);
    } else if (next.r > target.r || next.b > target.b || next.g > target.g) {
      onError?.();
      setTimeout(() => setMix({ r: 0, b: 0, g: 0 }), 320);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-xl bg-[#0B1024] border border-[#2C3354] text-center text-sm">
        Formule : <strong className="text-[#FF6B57]">2 Rouge</strong> · <strong className="text-[#38BDF8]">1 Bleu</strong> · <strong className="text-[#34D399]">2 Vert</strong>
      </div>
      <div className="text-center text-sm text-slate-300 tabular-nums">
        Bécher : {mix.r} R · {mix.b} B · {mix.g} V
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <button type="button" onClick={() => add('r')} className="min-h-[50px] rounded-xl bg-[#E5484D] font-bold text-white">+ Rouge</button>
        <button type="button" onClick={() => add('b')} className="min-h-[50px] rounded-xl bg-[#3B82F6] font-bold text-white">+ Bleu</button>
        <button type="button" onClick={() => add('g')} className="min-h-[50px] rounded-xl bg-[#22C55E] font-bold text-[#0B1024]">+ Vert</button>
      </div>
    </div>
  );
}

// 10. Saisir le code
function M10Code({ onWin, onError }: MissionPlayProps) {
  const secret = useMemo(() => String(10000 + Math.floor(Math.random() * 89999)), []);
  const [input, setInput] = useState('');
  const press = (d: string) => {
    if (d === 'C') {
      setInput('');
      return;
    }
    const next = (input + d).slice(0, 5);
    setInput(next);
    if (next === secret) setTimeout(() => onWin({ code: next }), 180);
    else if (next.length === 5) {
      onError?.();
      setTimeout(() => setInput(''), 300);
    }
  };

  return (
    <div className="space-y-3 max-w-[260px] mx-auto">
      <div className="flex justify-between items-center px-4 py-2 rounded-xl bg-[#FACC15]/20 border border-[#FACC15]/60 text-sm">
        <span className="text-amber-200">Code</span>
        <span className="font-mono font-bold tracking-widest text-white">{secret}</span>
      </div>
      <div className="h-12 rounded-xl bg-[#0B1024] border border-[#2C3354] flex items-center justify-center font-mono text-2xl font-bold tracking-[0.28em] text-[#34D399]">
        {input || '-----'}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="h-12 rounded-xl bg-[#202540] hover:bg-[#2F3861] font-bold text-white"
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}

// 11. Télécharger les données
function M11Telecharger({ onWin }: MissionPlayProps) {
  const [started, setStarted] = useState(false);
  const [pct, setPct] = useState(0);
  const wonRef = useRef(false);
  const isDone = pct >= 100;

  useEffect(() => {
    if (!started || isDone) return;
    const t = window.setInterval(() => {
      setPct((p) => Math.min(100, p + 5));
    }, 180);
    return () => window.clearInterval(t);
  }, [started, isDone]);

  useEffect(() => {
    if (!isDone || wonRef.current) return;
    wonRef.current = true;
    const t = window.setTimeout(() => onWin({ transferred: 100 }), 220);
    return () => window.clearTimeout(t);
  }, [isDone, onWin]);

  return (
    <div className="space-y-4 text-center">
      <div className="h-6 rounded-full bg-[#0B1024] border border-[#2C3354] overflow-hidden p-1">
        <div
          className="h-full rounded-full bg-[#38BDF8] transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="font-mono text-xl font-bold tabular-nums text-white">{pct}%</p>
      <button
        type="button"
        disabled={started}
        onClick={() => setStarted(true)}
        className="w-full min-h-[50px] rounded-2xl bg-[#38BDF8] hover:bg-[#5EC8F9] disabled:opacity-50 text-[#0B1024] font-extrabold"
      >
        {started ? 'Transfert en cours...' : 'Lancer le transfert'}
      </button>
    </div>
  );
}

// 12. Aligner les anneaux
function M12Anneaux({ onWin }: MissionPlayProps) {
  const [angles, setAngles] = useState([90, 180, 270]);
  const rotate = (idx: number) => {
    const next = angles.map((a, i) => (i === idx ? (a + 90) % 360 : a));
    setAngles(next);
    if (next.every((a) => a === 0)) setTimeout(() => onWin({ rings: next }), 200);
  };
  return (
    <div className="flex justify-center gap-4 py-2">
      {angles.map((a, i) => (
        <button
          key={i}
          type="button"
          onClick={() => rotate(i)}
          className={`w-20 h-20 rounded-full border-4 flex items-start justify-center p-1 transition ${
            a === 0 ? 'border-[#34D399]' : 'border-[#38BDF8]'
          }`}
          style={{ transform: `rotate(${a}deg)` }}
          aria-label={`Anneau ${i + 1}`}
        >
          <span className={`w-4 h-4 rounded-full ${a === 0 ? 'bg-[#34D399]' : 'bg-[#FACC15]'}`} />
        </button>
      ))}
    </div>
  );
}

// 13. Synchroniser les horloges
function M13Horloges({ onWin }: MissionPlayProps) {
  const targetH = 9;
  const targetM = 30;
  const [h, setH] = useState(6);
  const [m, setM] = useState(0);

  const check = (nh: number, nm: number) => {
    setH(nh);
    setM(nm);
    if (nh === targetH && nm === targetM) setTimeout(() => onWin({ h: nh, m: nm }), 200);
  };

  return (
    <div className="space-y-4 text-center">
      <div className="text-sm text-slate-300">
        Heure cible : <strong className="font-mono text-[#FACC15] text-lg">09:30</strong>
      </div>
      <div className="font-mono text-4xl font-extrabold tabular-nums text-white py-3 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        {String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => check((h + 1) % 12, m)} className="min-h-[48px] rounded-xl bg-[#202540] hover:bg-[#2F3861] font-bold">
          +1 Heure
        </button>
        <button type="button" onClick={() => check(h, (m + 15) % 60)} className="min-h-[48px] rounded-xl bg-[#202540] hover:bg-[#2F3861] font-bold">
          +15 Min
        </button>
      </div>
    </div>
  );
}

// 14. Trier les données
function M14TrierDonnees({ onWin, onError }: MissionPlayProps) {
  const nums = useMemo(() => [42, 12, 89, 27, 64], []);
  const sorted = useMemo(() => [...nums].sort((a, b) => a - b), [nums]);
  const [picked, setPicked] = useState<number[]>([]);

  const choose = (n: number) => {
    if (n !== sorted[picked.length]) {
      onError?.();
      setPicked([]);
      return;
    }
    const next = [...picked, n];
    setPicked(next);
    if (next.length === sorted.length) setTimeout(() => onWin({ order: next }), 180);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-center gap-2.5">
        {nums.map((n) => {
          const done = picked.includes(n);
          return (
            <button
              key={n}
              type="button"
              disabled={done}
              onClick={() => choose(n)}
              className={`w-16 h-16 rounded-2xl font-mono text-xl font-bold border-2 transition ${
                done
                  ? 'border-[#34D399] bg-[#34D399]/20 text-[#34D399]'
                  : 'border-[#3E4875] bg-[#0B1024] text-white hover:border-[#38BDF8]'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-slate-400 text-center tabular-nums">
        Triés : {picked.length} / {nums.length}
      </p>
    </div>
  );
}

export function renderMissionPart1(id: MissionId, props: MissionPlayProps) {
  switch (id) {
    case 'm01_cables': return <M01Cables {...props} />;
    case 'm02_filtre': return <M02Filtre {...props} />;
    case 'm03_circuit': return <M03Circuit {...props} />;
    case 'm04_pression': return <M04Pression {...props} />;
    case 'm05_energie': return <M05Energie {...props} />;
    case 'm06_scanner': return <M06Scanner {...props} />;
    case 'm07_echantillons': return <M07Echantillons {...props} />;
    case 'm08_desinfecter': return <M08Desinfecter {...props} />;
    case 'm09_analyses': return <M09Analyses {...props} />;
    case 'm10_code': return <M10Code {...props} />;
    case 'm11_telecharger': return <M11Telecharger {...props} />;
    case 'm12_anneaux': return <M12Anneaux {...props} />;
    case 'm13_horloges': return <M13Horloges {...props} />;
    case 'm14_trier_donnees': return <M14TrierDonnees {...props} />;
    default: return null;
  }
}
