import { useEffect } from 'react';
import {
  GAME_MODES,
  JOURNEY_GEN_PRESETS,
  LEVEL_CAP_PRESETS,
  type AppLang,
  type GameModeId,
  type JourneySettings
} from '../data/journeyStore';

interface JourneyDrawerProps {
  open: boolean;
  journey: JourneySettings;
  availableCount: number;
  totalCount: number;
  onChange: (next: JourneySettings) => void;
  onClose: () => void;
}

export function JourneyDrawer({
  open,
  journey,
  availableCount,
  totalCount,
  onChange,
  onClose
}: JourneyDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  if (!open) return null;

  const toggleGen = (gen: number) => {
    const exists = journey.enabledGens.includes(gen);
    let nextGens: number[];
    if (exists) {
      if (journey.enabledGens.length === 1) return; // keep at least 1 generation active
      nextGens = journey.enabledGens.filter((g) => g !== gen);
    } else {
      nextGens = [...journey.enabledGens, gen].sort((a, b) => a - b);
    }
    onChange({ ...journey, enabledGens: nextGens });
  };

  const applyPreset = (gens: number[]) => {
    onChange({ ...journey, enabledGens: [...gens] });
  };

  const setGameMode = (gameMode: GameModeId) => {
    onChange({ ...journey, gameMode });
  };

  const setLang = (lang: AppLang) => {
    onChange({ ...journey, lang });
  };

  const resetDefaults = () => {
    onChange({
      ...journey,
      gameMode: 'cobbleverse',
      enabledGens: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      levelCapEnabled: false,
      levelCap: 50
    });
  };

  const isPresetActive = (gens: number[]) =>
    gens.length === journey.enabledGens.length &&
    gens.every((g, idx) => journey.enabledGens[idx] === g);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="journey-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Regras da Minha Jornada"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 className="display-font" style={{ margin: 0, fontSize: '1.18rem' }}>
              Regras da Minha Jornada
            </h2>
            <p className="journey-section-sub" style={{ marginTop: 4 }}>
              Personalize o contexto global do CobbleDex. Suas regras são salvas no navegador e aplicadas na Pokédex, Golpes, Evoluções e Team Builder.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar painel">
            ✕
          </button>
        </div>

        {/* 1. Game / Modpack Mode */}
        <div className="journey-section">
          <div className="journey-section-title">
            <span>1. Modo / Jogo Ativo</span>
            <span className="pill-badge">Arquitetura Modular</span>
          </div>
          <div className="mode-cards-grid">
            {GAME_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mode-card-btn${journey.gameMode === m.id ? ' active' : ''}`}
                onClick={() => setGameMode(m.id)}
              >
                <div className="mode-card-top">
                  <span>{m.shortName}</span>
                  <span className="mode-card-badge">{m.badge}</span>
                </div>
                <span className="mode-card-desc">{m.subtitle}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 2. Released Generations */}
        <div className="journey-section">
          <div className="journey-section-title">
            <span>2. Gerações Liberadas no Servidor</span>
            <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-bright)' }}>
              {availableCount} / {totalCount} Pokémon ativos
            </span>
          </div>
          <p className="journey-section-sub">
            Ideal para campanhas progressivas do Cobbleverse (ex.: liberar só Gen 1–2 em Johto, depois ativar Gen 3–4 em Sinnoh).
          </p>

          <div className="gen-preset-row">
            {JOURNEY_GEN_PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                className={`gen-preset-btn${isPresetActive(pr.gens) ? ' active' : ''}`}
                onClick={() => applyPreset(pr.gens)}
                title={pr.desc}
              >
                {pr.label}
              </button>
            ))}
          </div>

          <div className="gen-toggle-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => {
              const active = journey.enabledGens.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  className={`gen-toggle-pill${active ? ' active' : ''}`}
                  onClick={() => toggleGen(g)}
                  aria-pressed={active}
                >
                  Gen {g}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Campaign Level Cap */}
        <div className="journey-section">
          <div className="journey-section-title">
            <span>3. Level Cap Atual da Campanha</span>
            <button
              type="button"
              className={`chip-btn${journey.levelCapEnabled ? ' active' : ''}`}
              onClick={() => onChange({ ...journey, levelCapEnabled: !journey.levelCapEnabled })}
            >
              {journey.levelCapEnabled ? 'Cap Ativado' : 'Cap Desativado'}
            </button>
          </div>
          <p className="journey-section-sub">
            Quando ativado, a ficha de cada Pokémon destaca quais golpes por nível e evoluções já estão liberados até o seu Cap atual (e alerta o que ainda está bloqueado).
          </p>

          <div className="cap-controls-row" style={{ opacity: journey.levelCapEnabled ? 1 : 0.55 }}>
            <input
              type="range"
              className="cap-range"
              min={5}
              max={100}
              step={1}
              value={journey.levelCap}
              onChange={(e) =>
                onChange({ ...journey, levelCapEnabled: true, levelCap: Number(e.target.value) })
              }
            />
            <span className="cap-value-box">Nv. {journey.levelCap}</span>
          </div>

          <div className="gen-preset-row">
            {LEVEL_CAP_PRESETS.map((lv) => (
              <button
                key={lv}
                type="button"
                className={`gen-preset-btn mono${
                  journey.levelCapEnabled && journey.levelCap === lv ? ' active' : ''
                }`}
                onClick={() => onChange({ ...journey, levelCapEnabled: true, levelCap: lv })}
              >
                Nv. {lv}
              </button>
            ))}
          </div>
        </div>

        {/* 4. Terminology Language */}
        <div className="journey-section">
          <div className="journey-section-title">
            <span>4. Idioma de Golpes, Tipos, Habilidades & Itens</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`chip-btn${journey.lang === 'pt' ? ' active' : ''}`}
                onClick={() => setLang('pt')}
              >
                PT-BR (Traduzido)
              </button>
              <button
                type="button"
                className={`chip-btn${journey.lang === 'en' ? ' active' : ''}`}
                onClick={() => setLang('en')}
              >
                English (Modpack)
              </button>
            </div>
          </div>
          <p className="journey-section-sub">
            Alterne rapidamente para Inglês se o seu Minecraft/Cobblemon exibe nomes de golpes e itens em inglês, mantendo as explicações estratégicas em português.
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={resetDefaults}>
            Restaurar padrão (Gen 1–9 sem cap)
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Aplicar regras
          </button>
        </div>
      </div>
    </div>
  );
}
