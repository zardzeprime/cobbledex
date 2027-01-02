import type { Rule } from './brain/formats';
import { isCobblemon } from './data/game';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Package, Search, X } from 'lucide-react';
import { getItemSpriteUrl, resolveHeldItem } from './data/itemsCatalog';
import spriteIds from './data/spriteIds.json';
import { getTypeLabel } from './data/typesChart';
import { TypeIcon } from './components/TypeIcon';
import { abilityName, dexNum, moveName, useApp, type SpriteMode } from './lib';
import type { DexIndexItem, PokemonType } from './types/pokemon';
import { fuzzyScorePokemon } from './utils/fuzzySearch';

const IDS = spriteIds as Record<string, string>;
const RAW = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
const broken = new Set<string>(); // evita repetir pedidos que já falharam nesta sessão

function spriteChain(id: number, slug: string, shiny: boolean, mode: SpriteMode, isBase: boolean, modelled: boolean): string[] {
  const pid = isBase ? String(id) : IDS[slug];
  const local = [`/sprites/${isBase || !pid ? id : slug}.webp`];
  const sd = `https://play.pokemonshowdown.com/sprites`;
  const s = shiny ? 'shiny/' : '';
  const gif = pid ? [`${RAW}/other/showdown/${s}${pid}.gif`] : [];
  const sdGif = [`${sd}/ani${shiny ? '-shiny' : ''}/${slug}.gif`];
  const shinyStill = shiny ? [...(pid ? [`${RAW}/other/home/shiny/${pid}.png`] : []), `${sd}/home-shiny/${slug}.png`] : [];
  if (mode === 'animated') return [...gif, ...sdGif, ...shinyStill, ...local];
  if (shiny) return [...shinyStill, ...local];
  if (mode === 'cobblemon' && isBase && modelled) return [`https://cobblemon.tools/pokedex/pokemon/${slug}/sprite.png`, ...local];
  return local;
}

export function Sprite({ id, slug, name, shiny = false, size = 64, mode, isBase, className = '' }: {
  id: number; slug?: string; name?: string; shiny?: boolean; size?: number; mode?: SpriteMode; isBase?: boolean; className?: string;
}) {
  const { settings, byId } = useApp();
  const p = byId.get(id);
  const s = slug || p?.slug || String(id);
  const base = isBase ?? (!slug || slug === p?.slug);
  // fora do Cobblemon, a arte comum no lugar do modelo do mod
  const m = mode === 'cobblemon' || (!mode && settings.sprite === 'cobblemon') ? (isCobblemon ? 'cobblemon' : 'art') : mode || settings.sprite;
  const chain = useMemo(() => spriteChain(id, s, shiny, m, base, p?.implemented !== false).filter((u) => !broken.has(u)), [id, s, shiny, m, base, p?.implemented]);
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [chain]);
  const src = chain[i];
  const fail = () => { broken.add(src); setI((n) => n + 1); };
  if (!src) return <span className={`sprite ${className}`} style={{ width: size, height: size }} aria-label={name || p?.name} />;
  return (
    <img
      className={`sprite ${className}`} src={src} width={size} height={size} alt={name || p?.name || ''} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={fail}
      // cobblemon.tools devolve um placeholder de 96px quando o modelo não foi renderizado
      onLoad={(e) => { if (src.includes('cobblemon.tools') && e.currentTarget.naturalWidth <= 96) fail(); }}
    />
  );
}

export function TypeChip({ type, small, onClick, active, mult }: { type: PokemonType; small?: boolean; onClick?: () => void; active?: boolean; mult?: string }) {
  const { settings } = useApp();
  const body = <><TypeIcon type={type} size={small ? 11 : 13} /><span>{getTypeLabel(type, settings.lang)}</span>{mult && <b>{mult}</b>}</>;
  const cls = `type${small ? ' sm' : ''}${active === false ? ' off' : ''}`;
  const style = { ['--t' as string]: `var(--t-${type})` };
  return onClick
    ? <button type="button" className={cls} style={style} onClick={onClick} aria-pressed={active}>{body}</button>
    : <span className={cls} style={style}>{body}</span>;
}

export function ItemTag({ name, why }: { name: string; why?: string }) {
  const { settings } = useApp();
  const it = resolveHeldItem(name);
  const [ok, setOk] = useState(true);
  return (
    <span className="itemtag tip-host" tabIndex={0}>
      {ok ? <img src={getItemSpriteUrl(it.spriteSlug)} alt="" width={28} height={28} onError={() => setOk(false)} /> : <Package className="item-none" size={18} />}
      <span>{settings.lang === 'en' ? it.enName : it.ptName}</span>
      <span className="tip" role="tooltip">{why || it.effectPt}</span>
    </span>
  );
}

export function MoveTag({ id, extra }: { id: string; extra?: ReactNode }) {
  const { db, settings } = useApp();
  const m = db.moves[id];
  if (!m) return null;
  const cat = m[2] === 'P' ? 'Physical' : m[2] === 'S' ? 'Special' : 'Status';
  return (
    <span className="movetag tip-host" tabIndex={0} style={{ ['--t' as string]: `var(--t-${m[1]})` }}>
      <span className="move-ic"><TypeIcon type={m[1]} size={13} /></span>
      <span className="move-nm">{moveName(db, id, settings.lang)}</span>
      {extra ?? <span className="move-pw">{m[3] > 1 ? m[3] : cat === 'Status' ? 'Status' : '—'}</span>}
      <span className="tip" role="tooltip"><b>{cat}{m[4] ? ` · ${m[4]}% de acerto` : ''} · {m[5]} PP</b>{m[7]}</span>
    </span>
  );
}

export function AbilityTag({ id, hidden }: { id: string; hidden?: boolean }) {
  const { db, settings } = useApp();
  return (
    <span className="abil tip-host" tabIndex={0}>
      {abilityName(db, id, settings.lang)}{hidden && <small>oculta</small>}
      <span className="tip" role="tooltip">{db.abilities[id]?.[1]}</span>
    </span>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal(); // sozinho, ele foca o botão de fechar
    d.querySelector<HTMLElement>('.modal-body input:not([type=checkbox]), .modal-body textarea')?.focus();
  }, []);
  return (
    <dialog ref={ref} className={`modal${wide ? ' wide' : ''}`} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <header><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Fechar" onClick={() => ref.current?.close()}><X size={18} /></button></header>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function searchDex(dex: DexIndexItem[], q: string, limit = 30): DexIndexItem[] {
  if (!q.trim()) return dex.slice(0, limit);
  return dex.map((p) => ({ p, s: fuzzyScorePokemon(p, q) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.p.id - b.p.id).slice(0, limit).map((x) => x.p);
}

export function SearchBox({ value, onChange, placeholder, autoFocus, onEnter }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; onEnter?: () => void }) {
  return (
    <label className="search">
      <Search size={17} aria-hidden="true" />
      <input type="search" value={value} placeholder={placeholder} autoFocus={autoFocus} spellCheck={false} autoComplete="off" aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onEnter?.()} />
    </label>
  );
}

/** Seletor de Pokémon com escolha de forma. keepOpen permite adicionar vários seguidos. */
export function PokemonPicker({ title, onPick, onClose, keepOpen, chosen, only, rule }: {
  title: string; onPick: (id: number, form: string) => void; onClose: () => void; keepOpen?: boolean; chosen?: Set<number>; /** monotype */ only?: PokemonType; /** formato: só quem pode, com a tier ao lado */ rule?: Rule | null;
}) {
  const { dex } = useApp();
  const [q, setQ] = useState('');
  const can = (id: number, form: string) => !rule || rule.allows(rule.slugOf(id, form));
  const list = useMemo(() => {
    const all = dex.filter((p) => (!only || (p.allTypes || p.types).includes(only)) && (!rule || ['base', ...(p.formList || []).map(([k]) => k)].some((k) => rule.allows(rule.slugOf(p.id, k)))));
    // sem busca, quem mais aparece no formato vem primeiro
    const r = (p: DexIndexItem) => Math.min(...['base', ...(p.formList || []).map(([k]) => k)].map((k) => (rule && can(p.id, k) ? rule.rank(rule.slugOf(p.id, k)) : undefined) ?? 999));
    return searchDex(rule && !q.trim() ? all.map((p) => [p, r(p)] as const).sort((a, b) => a[1] - b[1]).map(([p]) => p) : all, q, 40);
  }, [dex, q, only, rule]);
  const out = useMemo(() => (rule && q.trim() && !list.length ? searchDex(dex, q, 1)[0] : undefined), [rule, q, list, dex]);
  const pick = (p: DexIndexItem, form = 'base') => { onPick(p.id, form); if (!keepOpen) onClose(); else setQ(''); };
  return (
    <Modal title={title} onClose={onClose}>
      <SearchBox value={q} onChange={setQ} placeholder="Nome, número ou tipo" autoFocus onEnter={() => list[0] && pick(list[0])} />
      <ul className="picklist">
        {list.map((p) => {
          const forms = (p.formList || []).filter(([id, n]) => (rule ? !/gmax/.test(id) && rule.slugOf(p.id, id) !== rule.slugOf(p.id, 'base') && can(p.id, id) : /^(mega|alola|galar|hisui|paldea|primal)/.test(id)) && !/bias|totem/i.test(id + n));
          const base = can(p.id, 'base');
          return (
            <li key={p.id}>
              <button type="button" className="pick" disabled={!base} onClick={() => pick(p)}>
                <Sprite id={p.id} size={44} mode="art" />
                <span><b>{p.name}</b><small>{dexNum(p.id)}{rule && ` · ${base ? rule.tier(rule.slugOf(p.id, 'base')) : 'só a forma abaixo'}`}</small></span>
                <span className="types">{p.types.map((t) => <TypeChip key={t} type={t} small />)}</span>
                {chosen?.has(p.id) && <small className="ok">já tem</small>}
              </button>
              {forms.length > 0 && (q.trim() || !base || (rule && forms.some(([k]) => rule.rank(rule.slugOf(p.id, k)) !== undefined))) && (
                <div className="pickforms">{forms.map(([id, n]) => <button key={id} type="button" className="chip" onClick={() => pick(p, id)}>{n}</button>)}</div>
              )}
            </li>
          );
        })}
        {!list.length && out && rule ? <li className="empty">{out.name}: {rule.barred(rule.slugOf(out.id, 'base')) || 'não entra aqui'}.</li> : !list.length && <li className="empty">Nada com esse nome. Confira a grafia ou tente o número.</li>}
      </ul>
    </Modal>
  );
}

export function NumberField({ label, value, min, max, onChange, step = 1 }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  const [raw, setRaw] = useState(String(value));
  useEffect(() => setRaw(String(value)), [value]);
  const commit = () => { const n = Math.max(min, Math.min(max, Math.round(Number(raw)) || min)); setRaw(String(n)); onChange(n); };
  return (
    <label className="field num"><span>{label}</span>
      <input type="number" inputMode="numeric" min={min} max={max} step={step} value={raw}
        onChange={(e) => { setRaw(e.target.value); const n = Number(e.target.value); if (e.target.value && n >= min && n <= max) onChange(Math.round(n)); }} onBlur={commit} />
    </label>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><strong>{title}</strong>{children}</div>;
}
