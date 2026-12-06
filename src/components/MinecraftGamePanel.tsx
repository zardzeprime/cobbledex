import {
  BedDouble,
  Compass,
  Feather,
  Flame,
  Footprints,
  Lightbulb,
  Shield,
  Sparkles,
  Users,
  Waves
} from 'lucide-react';
import type { PokemonDetail } from '../types/pokemon';

interface MinecraftGamePanelProps {
  pokemon: PokemonDetail;
}

const RIDE_STAT_LABELS: Record<string, { label: string; color: string }> = {
  SPEED: { label: 'Velocidade', color: '#38bdf8' },
  ACCELERATION: { label: 'Aceleração', color: '#4ade80' },
  STAMINA: { label: 'Vigor', color: '#facc15' },
  JUMP: { label: 'Salto', color: '#c084fc' },
  SKILL: { label: 'Manobra', color: '#fb923c' }
};

function parseRangeAvg(val: string): number {
  const parts = String(val || '0').split('-').map(Number).filter((n) => !Number.isNaN(n));
  if (!parts.length) return 0;
  if (parts.length === 1) return Math.min(100, parts[0]);
  return Math.min(100, Math.round((parts[0] + parts[1]) / 2));
}

export function MinecraftGamePanel({ pokemon }: MinecraftGamePanelProps) {
  const beh = pokemon.behaviour;
  const riding = pokemon.riding;

  const traits: { label: string; cls: string; icon: 'shoulder' | 'light' | 'fire' | 'air' | 'water' | 'bed' | 'herd' | 'shield' }[] = [];

  if (pokemon.shoulderMountable) {
    traits.push({ label: 'Pousa no Ombro do Jogador', cls: 'shoulder', icon: 'shoulder' });
  }
  if (pokemon.lightLevel && pokemon.lightLevel > 0) {
    traits.push({ label: `Emite Luz Nv. ${pokemon.lightLevel}`, cls: 'light', icon: 'light' });
  }
  if (beh?.fireImmune) {
    traits.push({ label: 'Imune a Fogo / Lava', cls: 'fire', icon: 'fire' });
  }
  if (beh?.canSwimInLava || beh?.canWalkOnLava) {
    traits.push({ label: 'Navega na Lava', cls: 'fire', icon: 'fire' });
  }
  if (beh?.canFly) {
    traits.push({ label: 'Voa Livremente', cls: 'air', icon: 'air' });
  }
  if (beh?.canBreatheUnderwater) {
    traits.push({ label: 'Respira Embaixo d’Água', cls: 'water', icon: 'water' });
  }
  if (beh?.canWalkOnWater) {
    traits.push({ label: 'Anda Sobre a Água', cls: 'water', icon: 'water' });
  }
  if (beh?.avoidsWater) {
    traits.push({ label: 'Evita Água', cls: '', icon: 'water' });
  }
  if (beh?.willSleepOnBed) {
    traits.push({ label: 'Dorme na Cama do Jogador', cls: 'emerald', icon: 'bed' });
  } else if (beh?.canSleep) {
    traits.push({
      label: beh.sleepLight ? `Dorme (Luz ${beh.sleepLight})` : 'Dorme no Mundo',
      cls: '',
      icon: 'bed'
    });
  }
  if (beh?.herdMax && beh.herdMax > 1) {
    traits.push({ label: `Manada: até ${beh.herdMax}`, cls: '', icon: 'herd' });
  }
  if (beh?.willDefendOwner) {
    traits.push({ label: 'Defende o Dono', cls: 'emerald', icon: 'shield' });
  }
  if (beh?.willFlee) {
    traits.push({ label: 'Tímido (Foge)', cls: '', icon: 'shield' });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Behaviour & World Mechanics Traits */}
      <div className="mc-traits-grid">
        {traits.length > 0 ? (
          traits.map((t, idx) => (
            <span key={idx} className={`mc-trait-chip ${t.cls}`}>
              {t.icon === 'shoulder' && <Sparkles size={13} />}
              {t.icon === 'light' && <Lightbulb size={13} />}
              {t.icon === 'fire' && <Flame size={13} />}
              {t.icon === 'air' && <Feather size={13} />}
              {t.icon === 'water' && <Waves size={13} />}
              {t.icon === 'bed' && <BedDouble size={13} />}
              {t.icon === 'herd' && <Users size={13} />}
              {t.icon === 'shield' && <Shield size={13} />}
              <span>{t.label}</span>
            </span>
          ))
        ) : (
          <span className="panel-sub">Comportamento terrestre padrão no Minecraft.</span>
        )}

        {pokemon.baseExp ? (
          <span className="mc-trait-chip">
            <Footprints size={13} />
            <span>XP Base: <strong className="mono">{pokemon.baseExp}</strong></span>
          </span>
        ) : null}
      </div>

      {/* Cobblemon Riding / Mount Stats */}
      {riding && riding.modes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="variant-section-title" style={{ minWidth: 0 }}>
            <Compass size={12} style={{ color: 'var(--accent-2)' }} />
            Montaria Cobblemon ({riding.seats} {riding.seats > 1 ? 'Assentos' : 'Assento'})
          </div>

          <div className="riding-modes-grid">
            {riding.modes.map((m) => (
              <div key={m.mode} className="riding-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <strong className="display-font" style={{ fontSize: '0.9rem' }}>
                    {m.style}
                  </strong>
                  <span className={`mini-tag ${m.mode === 'AIR' ? 'regional' : m.mode === 'LIQUID' ? 'cobble' : 'legend'}`}>
                    {m.mode === 'AIR' ? 'Aérea' : m.mode === 'LIQUID' ? 'Aquática' : 'Terrestre'}
                  </span>
                </div>

                {Object.entries(m.stats).map(([statKey, rangeVal]) => {
                  const meta = RIDE_STAT_LABELS[statKey] || { label: statKey, color: '#94a3b8' };
                  const pct = parseRangeAvg(rangeVal);
                  return (
                    <div key={statKey} className="riding-stat-row">
                      <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>{meta.label}</span>
                      <div className="scale-ruler-track">
                        <div className="scale-ruler-bar" style={{ width: `${pct}%`, background: meta.color }} />
                      </div>
                      <span className="mono" style={{ textAlign: 'right', fontSize: '0.7rem' }}>
                        {rangeVal}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
