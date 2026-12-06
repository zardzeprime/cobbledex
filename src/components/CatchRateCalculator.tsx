import { useState } from 'react';

interface CatchRateCalculatorProps {
  catchRate: number;
}

type HpPreset = 'full' | 'red';
type StatusPreset = 'none' | 'para' | 'sleep';

function PokeballSvg({ top, band = '#111827', accent }: { top: string; band?: string; accent?: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="10.5" fill="#f8fafc" stroke={band} strokeWidth="2" />
      <path d="M 1.5 12 A 10.5 10.5 0 0 1 22.5 12 Z" fill={top} />
      {accent && <path d="M 6 5.5 L 9.5 9 M 18 5.5 L 14.5 9" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />}
      <rect x="1.5" y="10.8" width="21" height="2.4" fill={band} />
      <circle cx="12" cy="12" r="3.6" fill="#f8fafc" stroke={band} strokeWidth="2" />
      <circle cx="12" cy="12" r="1.4" fill={accent || top} />
    </svg>
  );
}

// Authentic Gen 8/9 & Cobblemon catch probability formula
function computeCatchProbability(
  catchRate: number,
  ballMult: number,
  hpPreset: HpPreset,
  statusPreset: StatusPreset
): number {
  const hpFactor = hpPreset === 'red' ? 0.99 : 1 / 3; // (3*maxHP - 2*curHP)/(3*maxHP)
  const statusBonus = statusPreset === 'sleep' ? 2.5 : statusPreset === 'para' ? 1.5 : 1;
  const a = hpFactor * catchRate * ballMult * statusBonus;
  if (a >= 255) return 100;
  const b = 65536 / Math.pow(255 / Math.max(1, a), 0.1875);
  const prob = Math.pow(Math.min(1, b / 65536), 4) * 100;
  return Math.min(100, Math.max(0.4, Number(prob.toFixed(1))));
}

const BALLS = [
  { name: 'Poké Ball', mult: 1, note: '1× Padrão', top: '#ef4444' },
  { name: 'Great Ball', mult: 1.5, note: '1.5× Padrão', top: '#3b82f6', accent: '#ef4444' },
  { name: 'Ultra Ball', mult: 2, note: '2× Padrão', top: '#1e293b', accent: '#facc15' },
  { name: 'Dusk Ball', mult: 3, note: '3× Noite / Caverna', top: '#16a34a', accent: '#f97316' },
  { name: 'Timer / Repeat', mult: 4, note: '4× Turno 10+ / Já capt.', top: '#e2e8f0', accent: '#ef4444' },
  { name: 'Quick Ball', mult: 5, note: '5× no 1º Turno', top: '#0284c7', accent: '#facc15' }
];

export function CatchRateCalculator({ catchRate }: CatchRateCalculatorProps) {
  const [hpMode, setHpMode] = useState<HpPreset>('red');
  const [statusMode, setStatusMode] = useState<StatusPreset>('sleep');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
      <div className="catch-controls-row">
        <div className="segmented" role="group" aria-label="HP do alvo">
          <button
            type="button"
            className={`seg-btn${hpMode === 'full' ? ' active accent' : ''}`}
            onClick={() => setHpMode('full')}
          >
            HP 100%
          </button>
          <button
            type="button"
            className={`seg-btn${hpMode === 'red' ? ' active accent' : ''}`}
            onClick={() => setHpMode('red')}
          >
            1 HP (False Swipe)
          </button>
        </div>

        <div className="segmented" role="group" aria-label="Status do alvo">
          <button
            type="button"
            className={`seg-btn${statusMode === 'none' ? ' active accent' : ''}`}
            onClick={() => setStatusMode('none')}
          >
            Normal
          </button>
          <button
            type="button"
            className={`seg-btn${statusMode === 'para' ? ' active accent' : ''}`}
            onClick={() => setStatusMode('para')}
          >
            Paralisia (1.5×)
          </button>
          <button
            type="button"
            className={`seg-btn${statusMode === 'sleep' ? ' active accent' : ''}`}
            onClick={() => setStatusMode('sleep')}
          >
            Sono (2.5×)
          </button>
        </div>
      </div>

      <div className="pokeballs-grid">
        {BALLS.map((ball) => {
          const pct = computeCatchProbability(catchRate, ball.mult, hpMode, statusMode);
          const barColor = pct >= 70 ? '#4ade80' : pct >= 35 ? '#facc15' : '#fb923c';
          return (
            <div key={ball.name} className="pokeball-card">
              <div className="pokeball-card-top">
                <PokeballSvg top={ball.top} accent={ball.accent} />
                <div style={{ minWidth: 0 }}>
                  <div className="display-font" style={{ fontWeight: 700, fontSize: '0.84rem', lineHeight: 1.15 }}>
                    {ball.name}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>{ball.note}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Chance/bola</span>
                <span className="pokeball-pct" style={{ color: barColor }}>
                  {pct}%
                </span>
              </div>
              <div className="pokeball-bar">
                <span style={{ width: `${pct}%`, background: barColor }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
