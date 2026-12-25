import { useEffect, useMemo, useRef, useState } from 'react';
import type { MissionId } from '../../../shared/station/types';
import type { MissionPlayProps } from './MissionsPart1';

// 15. Stabiliser le noyau
function M15Noyau({ onWin }: MissionPlayProps) {
  const targets = [70, 35, 80];
  const [vals, setVals] = useState([20, 80, 30]);
  const wonRef = useRef(false);
  const winTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
    };
  }, []);

  const update = (i: number, v: number) => {
    const next = vals.map((cur, idx) => (idx === i ? v : cur));
    setVals(next);
    if (!wonRef.current && next.every((x, idx) => Math.abs(x - targets[idx]) <= 8)) {
      wonRef.current = true;
      winTimerRef.current = window.setTimeout(() => onWin({ core: next }), 220);
    }
  };

  return (
    <div className="space-y-4">
      {vals.map((v, i) => {
        const ok = Math.abs(v - targets[i]) <= 8;
        return (
          <div key={i} className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-300 tabular-nums">
              <span>Barre {i + 1} (cible {targets[i]}%)</span>
              <span className={ok ? 'text-[#34D399] font-bold' : ''}>{v}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={v}
              onChange={(e) => update(i, Number(e.target.value))}
              className="w-full accent-[#F97316]"
            />
          </div>
        );
      })}
    </div>
  );
}

// 16. Reproduire les lumières (Simon sequence, 3 rounds)
function M16Lumieres({ onWin }: MissionPlayProps) {
  const fullSeq = useMemo(() => [0, 3, 1, 2], []);
  const [round, setRound] = useState(1);
  const [lit, setLit] = useState<number | null>(null);
  const [playerStep, setPlayerStep] = useState(0);
  const [showing, setShowing] = useState(true);
  const padColors = ['#E5484D', '#3B82F6', '#22C55E', '#FACC15'];
  const flashTimerRef = useRef<number | null>(null);
  const winTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setShowing(true);
    setPlayerStep(0);
    let idx = 0;
    const t = window.setInterval(() => {
      if (idx >= round + 1) {
        setLit(null);
        setShowing(false);
        window.clearInterval(t);
        return;
      }
      setLit(fullSeq[idx]);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => {
        flashTimerRef.current = null;
        setLit(null);
      }, 320);
      idx += 1;
    }, 550);
    return () => {
      window.clearInterval(t);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, [round, fullSeq]);

  const press = (id: number) => {
    if (showing) return;
    setLit(id);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setLit(null);
    }, 160);
    if (id !== fullSeq[playerStep]) {
      setPlayerStep(0);
      return;
    }
    const nextStep = playerStep + 1;
    if (nextStep >= round + 1) {
      if (round >= 3) {
        if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
        winTimerRef.current = window.setTimeout(() => onWin({ simon: 3 }), 220);
      } else {
        setRound((r) => r + 1);
      }
    } else {
      setPlayerStep(nextStep);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 max-w-[260px] mx-auto">
        {padColors.map((hex, i) => (
          <button
            key={i}
            type="button"
            disabled={showing}
            onClick={() => press(i)}
            className={`h-20 rounded-2xl border-2 border-[#0E101E] transition-transform ${
              lit === i ? 'scale-105 brightness-125 ring-4 ring-white' : 'opacity-80'
            }`}
            style={{ backgroundColor: hex }}
            aria-label={`Lumière ${i + 1}`}
          />
        ))}
      </div>
      <p className="text-xs text-center text-slate-400 tabular-nums">
        {showing ? 'Mémorise la séquence...' : `Manche ${round}/3 — à toi de jouer`}
      </p>
    </div>
  );
}

// 17. Recharger la batterie
function M17Batterie({ onWin }: MissionPlayProps) {
  const [lvl, setLvl] = useState(0);
  const [holding, setHolding] = useState(false);
  const [msg, setMsg] = useState('Relâche entre 65% et 85%.');

  useEffect(() => {
    if (!holding) return;
    const t = window.setInterval(() => {
      setLvl((v) => (v >= 100 ? 0 : v + 4));
    }, 60);
    return () => window.clearInterval(t);
  }, [holding]);

  const release = () => {
    setHolding(false);
    if (lvl >= 65 && lvl <= 85) {
      setMsg('Charge parfaite !');
      setTimeout(() => onWin({ level: lvl }), 180);
    } else {
      setMsg('Hors zone verte — réessaie !');
      setLvl(0);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative h-10 rounded-xl bg-[#0B1024] border border-[#2C3354] overflow-hidden">
        <div className="absolute top-0 bottom-0 left-[65%] w-[20%] bg-[#22C55E]/35 border-x border-[#22C55E]" />
        <div className="h-full bg-[#FACC15] transition-all duration-75" style={{ width: `${lvl}%` }} />
      </div>
      <p className="text-xs text-center text-slate-300 tabular-nums">{msg} ({lvl}%)</p>
      <button
        type="button"
        onPointerDown={() => setHolding(true)}
        onPointerUp={release}
        onPointerLeave={() => holding && release()}
        className="w-full min-h-[52px] rounded-2xl bg-[#FACC15] text-[#0B1024] font-extrabold select-none"
      >
        Maintenir pour charger
      </button>
    </div>
  );
}

// 18. Remplacer les fusibles
function M18Fusibles({ onWin }: MissionPlayProps) {
  const specs = ['10A', '20A', '30A'];
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const order = ['30A', '10A', '20A'];

  const insert = (s: string) => {
    if (picked !== s) {
      setPicked(null);
      return;
    }
    const next = { ...done, [s]: true };
    setDone(next);
    setPicked(null);
    if (Object.keys(next).length === 3) setTimeout(() => onWin({ fuses: 3 }), 180);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {order.map((s) => (
          <button
            key={s}
            type="button"
            disabled={done[s]}
            onClick={() => insert(s)}
            className={`h-20 rounded-2xl border-2 border-dashed font-mono font-bold ${
              done[s] ? 'border-[#34D399] bg-[#34D399]/20 text-[#34D399]' : 'border-[#F97316]/60 text-slate-300'
            }`}
          >
            {done[s] ? `✓ ${s}` : `Slot ${s}`}
          </button>
        ))}
      </div>
      <div className="flex justify-center gap-3">
        {specs.map((s) => (
          <button
            key={s}
            type="button"
            disabled={done[s]}
            onClick={() => setPicked(s)}
            className={`px-5 py-2.5 rounded-xl font-mono font-bold bg-[#F97316] text-[#0B1024] ${
              done[s] ? 'opacity-25' : picked === s ? 'ring-2 ring-white scale-105' : ''
            }`}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

// 19. Arroser les plantes
function M19Arroser({ onWin }: MissionPlayProps) {
  const [pots, setPots] = useState([20, 10, 30]);
  const water = (i: number) => {
    const next = pots.map((v, idx) => (idx === i ? (v >= 95 ? 10 : Math.min(100, v + 25)) : v));
    setPots(next);
    if (next.every((v) => v >= 70 && v <= 90)) setTimeout(() => onWin({ watered: next }), 200);
  };
  return (
    <div className="grid grid-cols-3 gap-3">
      {pots.map((v, i) => {
        const ok = v >= 70 && v <= 90;
        return (
          <button
            key={i}
            type="button"
            onClick={() => water(i)}
            className="p-3 rounded-2xl bg-[#0B1024] border border-[#2C3354] flex flex-col items-center gap-2"
          >
            <div className="relative w-10 h-28 rounded-xl bg-[#1E293B] overflow-hidden">
              <div className="absolute inset-x-0 bottom-[70%] h-[20%] bg-[#22C55E]/30 border-y border-[#22C55E]" />
              <div
                className={`absolute inset-x-0 bottom-0 transition-all ${ok ? 'bg-[#34D399]' : 'bg-[#38BDF8]'}`}
                style={{ height: `${v}%` }}
              />
            </div>
            <span className="text-xs font-bold tabular-nums">{v}%</span>
          </button>
        );
      })}
    </div>
  );
}

// 20. Remplir les réservoirs
function M20Reservoirs({ onWin }: MissionPlayProps) {
  const targets = [60, 40];
  const [tanks, setTanks] = useState([0, 0]);
  const add = (i: number, amt: number) => {
    const next = tanks.map((v, idx) => (idx === i ? Math.max(0, Math.min(100, v + amt)) : v));
    setTanks(next);
    if (next[0] === targets[0] && next[1] === targets[1]) setTimeout(() => onWin({ tanks: next }), 200);
  };
  return (
    <div className="grid grid-cols-2 gap-4">
      {tanks.map((v, i) => (
        <div key={i} className="p-3 rounded-2xl bg-[#0B1024] border border-[#2C3354] text-center space-y-2">
          <div className="text-xs text-slate-400">Cible : <strong className="text-[#34D399]">{targets[i]} L</strong></div>
          <div className="text-2xl font-mono font-bold tabular-nums text-white">{v} L</div>
          <div className="flex justify-center gap-2">
            <button type="button" onClick={() => add(i, -10)} className="px-3 py-2 rounded-lg bg-[#202540] font-bold">−10</button>
            <button type="button" onClick={() => add(i, 20)} className="px-3 py-2 rounded-lg bg-[#38BDF8] text-[#0B1024] font-bold">+20</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// 21. Identifier les plantes
function M21IdentifierPlantes({ onWin }: MissionPlayProps) {
  const pairs = [
    { id: 'fougere', leaf: 'Fougère', clue: 'Frondes découpées' },
    { id: 'cactus', leaf: 'Cactus', clue: 'Tige charnue épineuse' },
    { id: 'bambou', leaf: 'Bambou', clue: 'Tige creuse segmentée' },
  ];
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const match = (id: string) => {
    if (picked !== id) {
      setPicked(null);
      return;
    }
    const next = { ...done, [id]: true };
    setDone(next);
    setPicked(null);
    if (Object.keys(next).length === 3) setTimeout(() => onWin({ plants: 3 }), 180);
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {pairs.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={done[p.id]}
            onClick={() => setPicked(p.id)}
            className={`min-h-[48px] rounded-xl bg-[#22C55E] text-[#0B1024] font-bold text-xs ${
              done[p.id] ? 'opacity-25' : picked === p.id ? 'ring-2 ring-white' : ''
            }`}
          >
            {p.leaf}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {[pairs[2], pairs[0], pairs[1]].map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={done[p.id]}
            onClick={() => match(p.id)}
            className={`w-full min-h-[44px] px-4 rounded-xl border text-left text-xs font-medium ${
              done[p.id] ? 'border-[#34D399] bg-[#34D399]/20 text-emerald-200' : 'border-[#2C3354] bg-[#0B1024] text-slate-300'
            }`}
          >
            {done[p.id] ? `✓ ${p.leaf} — ${p.clue}` : p.clue}
          </button>
        ))}
      </div>
    </div>
  );
}

// 22. Cultiver les graines
function M22CultiverGraines({ onWin }: MissionPlayProps) {
  const steps = ['Graine', 'Eau', 'Lumière'];
  const [pots, setPots] = useState([0, 0]);
  const [action, setAction] = useState(0);

  const apply = (i: number) => {
    if (pots[i] !== action) return;
    const next = pots.map((v, idx) => (idx === i ? v + 1 : v));
    setPots(next);
    if (next.every((v) => v === 3)) setTimeout(() => onWin({ grown: 2 }), 200);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {steps.map((s, idx) => (
          <button
            key={s}
            type="button"
            onClick={() => setAction(idx)}
            className={`min-h-[46px] rounded-xl font-bold text-xs border ${
              action === idx ? 'bg-[#22C55E] border-[#22C55E] text-[#0B1024]' : 'bg-[#202540] border-[#2C3354] text-slate-200'
            }`}
          >
            {idx + 1}. {s}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {pots.map((stage, i) => (
          <button
            key={i}
            type="button"
            onClick={() => apply(i)}
            className="h-24 rounded-2xl bg-[#0B1024] border border-[#2C3354] flex flex-col items-center justify-center gap-1"
          >
            <span className="text-sm font-bold text-white">Bac {i + 1}</span>
            <span className="text-xs text-[#34D399]">
              {stage === 0 ? 'Terre nue' : stage === 1 ? 'Semé' : stage === 2 ? 'Arrosé' : '✓ Poussé !'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// 23. Trier les caisses
function M23TrierCaisses({ onWin }: MissionPlayProps) {
  const queue = [
    { name: 'Clé anglaise', cat: 'Outils' },
    { name: 'Pomme sèche', cat: 'Vivres' },
    { name: 'Puce GPU', cat: 'Tech' },
    { name: 'Tournevis', cat: 'Outils' },
    { name: 'Ration B', cat: 'Vivres' },
    { name: 'Batterie', cat: 'Tech' },
  ];
  const [idx, setIdx] = useState(0);
  const pick = (cat: string) => {
    if (queue[idx].cat !== cat) return;
    if (idx + 1 >= queue.length) {
      setIdx(queue.length);
      setTimeout(() => onWin({ sorted: 6 }), 180);
    } else {
      setIdx((i) => i + 1);
    }
  };
  return (
    <div className="space-y-4 text-center">
      <div className="p-5 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        <div className="text-xs text-slate-400 tabular-nums mb-1">{Math.min(idx + 1, 6)} / 6</div>
        <div className="font-display text-xl font-bold text-white">
          {idx < queue.length ? queue[idx].name : '✓ Tout est trié'}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['Outils', 'Vivres', 'Tech'].map((c) => (
          <button
            key={c}
            type="button"
            disabled={idx >= queue.length}
            onClick={() => pick(c)}
            className="min-h-[48px] rounded-xl bg-[#F5B841] text-[#0B1024] font-bold text-sm"
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
}

// 24. Distribuer les colis
function M24Colis({ onWin }: MissionPlayProps) {
  const parcels = [
    { label: 'Médicaments', dest: 'Infirmerie' },
    { label: 'Engrais bio', dest: 'Serre' },
    { label: 'Câbles HT', dest: 'Maintenance' },
  ];
  const [idx, setIdx] = useState(0);
  const send = (dest: string) => {
    if (parcels[idx].dest !== dest) return;
    if (idx + 1 >= parcels.length) {
      setIdx(parcels.length);
      setTimeout(() => onWin({ parcels: 3 }), 180);
    } else {
      setIdx((i) => i + 1);
    }
  };
  return (
    <div className="space-y-4 text-center">
      <div className="p-4 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
        <div className="text-xs text-slate-400">Colis {Math.min(idx + 1, 3)}/3</div>
        <div className="font-bold text-lg text-white mt-1">
          {idx < parcels.length ? parcels[idx].label : '✓ Expédiés'}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['Infirmerie', 'Serre', 'Maintenance'].map((d) => (
          <button
            key={d}
            type="button"
            disabled={idx >= parcels.length}
            onClick={() => send(d)}
            className="min-h-[48px] rounded-xl bg-[#202540] hover:bg-[#F5B841] hover:text-[#0B1024] font-semibold text-xs transition"
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  );
}

// 25. Scanner les stocks
function M25ScannerStocks({ onWin }: MissionPlayProps) {
  const target = 'X-40';
  const grid = ['X-40', 'B-12', 'X-40', 'C-08', 'A-91', 'X-40', 'D-33', 'X-40'];
  const [scanned, setScanned] = useState<number[]>([]);
  const scan = (i: number) => {
    if (grid[i] !== target || scanned.includes(i)) return;
    const next = [...scanned, i];
    setScanned(next);
    if (next.length === 4) setTimeout(() => onWin({ scanned: 4 }), 180);
  };
  return (
    <div className="space-y-3">
      <div className="text-xs text-center text-slate-300">
        Code recherché : <strong className="font-mono text-[#FACC15]">{target}</strong> ({scanned.length}/4)
      </div>
      <div className="grid grid-cols-4 gap-2">
        {grid.map((code, i) => (
          <button
            key={i}
            type="button"
            onClick={() => scan(i)}
            className={`h-14 rounded-xl font-mono text-xs font-bold border ${
              scanned.includes(i)
                ? 'border-[#34D399] bg-[#34D399]/20 text-[#34D399]'
                : 'border-[#2C3354] bg-[#0B1024] text-white'
            }`}
          >
            {scanned.includes(i) ? '✓' : code}
          </button>
        ))}
      </div>
    </div>
  );
}

// 26. Débloquer le convoyeur
function M26Convoyeur({ onWin }: MissionPlayProps) {
  const [tiles, setTiles] = useState([1, 3, 1]);
  const turn = (i: number) => {
    const next = tiles.map((r, idx) => (idx === i ? (r + 1) % 4 : r));
    setTiles(next);
    if (next.every((r) => r % 2 === 0)) setTimeout(() => onWin({ belt: next }), 200);
  };
  return (
    <div className="flex items-center justify-center gap-3 p-5 rounded-2xl bg-[#0B1024] border border-[#2C3354]">
      <span className="text-xs font-bold text-[#F5B841]">IN</span>
      {tiles.map((r, i) => {
        const ok = r % 2 === 0;
        return (
          <button
            key={i}
            type="button"
            onClick={() => turn(i)}
            className={`w-16 h-16 rounded-xl border-2 flex items-center justify-center ${
              ok ? 'border-[#34D399] bg-[#34D399]/15' : 'border-[#F5B841]/70 bg-[#171B30]'
            }`}
          >
            <div
              className={`w-11 h-4 rounded-sm transition-transform ${ok ? 'bg-[#34D399]' : 'bg-[#F5B841]'}`}
              style={{ transform: `rotate(${r * 90}deg)` }}
            />
          </button>
        );
      })}
      <span className="text-xs font-bold text-[#34D399]">OUT</span>
    </div>
  );
}

// 27. Régler l'antenne
function M27Antenne({ onWin }: MissionPlayProps) {
  const target = 215;
  const [angle, setAngle] = useState(40);
  const wonRef = useRef(false);
  const winTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
    };
  }, []);

  const signal = Math.max(0, Math.round(100 - Math.abs(angle - target) * 1.1));
  const change = (v: number) => {
    setAngle(v);
    if (!wonRef.current && Math.abs(v - target) <= 5) {
      wonRef.current = true;
      winTimerRef.current = window.setTimeout(() => onWin({ angle: v }), 220);
    }
  };
  return (
    <div className="space-y-4 text-center">
      <div className="text-3xl font-mono font-extrabold tabular-nums text-white">{signal}%</div>
      <input
        type="range"
        min={0}
        max={360}
        value={angle}
        onChange={(e) => change(Number(e.target.value))}
        className="w-full accent-[#8B5CF6]"
      />
      <p className="text-xs text-slate-400">Azimut : {angle}° — vise ≥ 95 %</p>
    </div>
  );
}

// 28. Décrypter le message
function M28Decrypter({ onWin }: MissionPlayProps) {
  const key = '▲=S  ●=O  ◆=S';
  const [guess, setGuess] = useState('');
  const check = (val: string) => {
    const clean = val.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    setGuess(clean);
    if (clean === 'SOS') setTimeout(() => onWin({ decoded: clean }), 200);
  };
  return (
    <div className="space-y-4 text-center">
      <div className="p-3 rounded-xl bg-[#0B1024] border border-[#2C3354] text-sm text-violet-200 font-mono">
        Clé : {key}
      </div>
      <div className="text-2xl tracking-[0.5em] font-bold text-white">▲ ● ◆</div>
      <input
        type="text"
        value={guess}
        onChange={(e) => check(e.target.value)}
        placeholder="3 lettres"
        maxLength={3}
        className="w-40 mx-auto block min-h-[48px] text-center font-mono text-2xl font-bold uppercase rounded-xl bg-[#0B1024] border border-[#8B5CF6] text-white"
      />
    </div>
  );
}

// 29. Régler les fréquences
function M29Frequences({ onWin }: MissionPlayProps) {
  const [freq, setFreq] = useState(25);
  const [amp, setAmp] = useState(80);
  const wonRef = useRef(false);
  const winTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
    };
  }, []);

  const check = (f: number, a: number) => {
    setFreq(f);
    setAmp(a);
    if (!wonRef.current && Math.abs(f - 62) <= 5 && Math.abs(a - 45) <= 5) {
      wonRef.current = true;
      winTimerRef.current = window.setTimeout(() => onWin({ f, a }), 220);
    }
  };
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="flex justify-between text-xs text-slate-300 tabular-nums">
          <span>Fréquence (cible 62 MHz)</span>
          <span>{freq}</span>
        </div>
        <input type="range" min={10} max={100} value={freq} onChange={(e) => check(Number(e.target.value), amp)} className="w-full accent-[#8B5CF6]" />
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-xs text-slate-300 tabular-nums">
          <span>Amplitude (cible 45 dB)</span>
          <span>{amp}</span>
        </div>
        <input type="range" min={10} max={100} value={amp} onChange={(e) => check(freq, Number(e.target.value))} className="w-full accent-[#38BDF8]" />
      </div>
    </div>
  );
}

// 30. Connecter les satellites
function M30Satellites({ onWin }: MissionPlayProps) {
  const nodes = [
    { id: 1, x: 18, y: 70 },
    { id: 2, x: 35, y: 24 },
    { id: 3, x: 58, y: 60 },
    { id: 4, x: 75, y: 22 },
    { id: 5, x: 86, y: 72 },
    { id: 6, x: 50, y: 84 },
  ];
  const [linked, setLinked] = useState<number[]>([]);
  const press = (id: number) => {
    if (id !== linked.length + 1) return;
    const next = [...linked, id];
    setLinked(next);
    if (next.length === nodes.length) setTimeout(() => onWin({ satellites: 6 }), 200);
  };
  return (
    <div className="relative h-56 rounded-2xl bg-[#0B1024] border border-[#2C3354] overflow-hidden">
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {linked.slice(1).map((id, i) => {
          const a = nodes[linked[i] - 1];
          const b = nodes[id - 1];
          return (
            <line
              key={id}
              x1={`${a.x}%`}
              y1={`${a.y}%`}
              x2={`${b.x}%`}
              y2={`${b.y}%`}
              stroke="#34D399"
              strokeWidth="4"
            />
          );
        })}
      </svg>
      {nodes.map((n) => {
        const done = linked.includes(n.id);
        return (
          <button
            key={n.id}
            type="button"
            onClick={() => press(n.id)}
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full font-bold text-sm border-2 transition ${
              done
                ? 'bg-[#34D399] border-white text-[#0B1024]'
                : 'bg-[#8B5CF6] border-[#0B1024] text-white hover:scale-110'
            }`}
          >
            {n.id}
          </button>
        );
      })}
    </div>
  );
}

export function renderMissionPart2(id: MissionId, props: MissionPlayProps) {
  switch (id) {
    case 'm15_noyau': return <M15Noyau {...props} />;
    case 'm16_lumieres': return <M16Lumieres {...props} />;
    case 'm17_batterie': return <M17Batterie {...props} />;
    case 'm18_fusibles': return <M18Fusibles {...props} />;
    case 'm19_arroser': return <M19Arroser {...props} />;
    case 'm20_reservoirs': return <M20Reservoirs {...props} />;
    case 'm21_identifier_plantes': return <M21IdentifierPlantes {...props} />;
    case 'm22_cultiver_graines': return <M22CultiverGraines {...props} />;
    case 'm23_trier_caisses': return <M23TrierCaisses {...props} />;
    case 'm24_colis': return <M24Colis {...props} />;
    case 'm25_scanner_stocks': return <M25ScannerStocks {...props} />;
    case 'm26_convoyeur': return <M26Convoyeur {...props} />;
    case 'm27_antenne': return <M27Antenne {...props} />;
    case 'm28_decrypter': return <M28Decrypter {...props} />;
    case 'm29_frequences': return <M29Frequences {...props} />;
    case 'm30_satellites': return <M30Satellites {...props} />;
    default: return null;
  }
}
