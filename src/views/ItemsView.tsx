import { useEffect, useMemo, useState } from 'react';
import { Package } from 'lucide-react';
import { HELD_ITEMS_CATALOG, getItemSpriteUrl, type HeldItemInfo } from '../data/itemsCatalog';
import { game, isCobblemon, itemExists } from '../data/game';
import { useApp } from '../lib';
import { Empty, SearchBox, Seg, Sprite } from '../ui';

const USES: [string, string, RegExp][] = [
  ['all', 'Tudo', /./], ['dmg', 'Bater mais forte', /^(Ofensivo)$/], ['def', 'Aguentar mais', /^(Defensivo)$/], ['berry', 'Berries', /^Berry$/], ['util', 'Truques e utilidade', /^Utilidade$/], ['sig', 'Exclusivos', /^(Assinatura|Mega Pedra)$/]
];
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function Ic({ slug }: { slug: string }) {
  const [ok, setOk] = useState(true);
  return ok ? <img src={getItemSpriteUrl(slug)} alt="" width={32} height={32} loading="lazy" onError={() => setOk(false)} /> : <Package className="item-none" size={22} />;
}

export default function ItemsView() {
  const { route, go, db, dex } = useApp();
  const tab = route.tab === 'drops' && isCobblemon ? 'drops' : route.tab === 'mega' && game.mega ? 'mega' : 'batalha';
  const [q, setQ] = useState('');
  useEffect(() => { const d = sessionStorage.getItem('drop'); if (d && tab === 'drops') { setQ(d); sessionStorage.removeItem('drop'); } }, [tab]);
  return (
    <section className="page">
      <div className="page-h"><h1>Itens</h1><div className="tabs" role="tablist">{([['batalha', 'De batalha'], ['mega', 'Mega Stones'], ['drops', 'Quem dropa']] as const).filter(([id]) => (id !== 'drops' || isCobblemon) && (id !== 'mega' || game.mega)).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setQ(''); go(id === 'batalha' ? '/itens' : `/itens/${id}`); }}>{l}</button>)}</div></div>
      <div className="toolbar"><SearchBox value={q} onChange={setQ} placeholder={tab === 'drops' ? 'Item em inglês ou português' : tab === 'mega' ? 'Mega Stone ou Pokémon' : 'Nome ou o que você quer que ele faça'} /></div>
      {tab === 'batalha' && <Battle q={q} />}
      {tab === 'mega' && <Mega q={q} stones={db.sets.stones} dex={dex} />}
      {tab === 'drops' && <Drops q={q} />}
    </section>
  );
}

function Battle({ q }: { q: string }) {
  const { settings } = useApp();
  const [use, setUse] = useState('all');
  const re = USES.find((u) => u[0] === use)![2];
  const n = norm(q.trim());
  const list = HELD_ITEMS_CATALOG.filter((i) => itemExists(i.enName) && re.test(i.category) && (!n || norm(`${i.enName} ${i.ptName} ${i.effectPt}`).includes(n)));
  const nm = (i: HeldItemInfo) => (settings.lang === 'en' ? [i.enName, i.ptName] : [i.ptName, i.enName]);
  return (
    <>
      <Seg label="Para que serve" value={use} onChange={setUse} options={USES.map(([id, l]) => [id, l])} />
      <ul className="itemlist">{list.map((i) => <li key={i.id}><Ic slug={i.spriteSlug} /><div><b>{nm(i)[0]}</b>{nm(i)[1] !== nm(i)[0] && <small>{nm(i)[1]}</small>}<p>{i.effectPt}</p></div></li>)}</ul>
      {!list.length && <Empty title="Nenhum item com esse nome ou efeito" />}
    </>
  );
}

function Mega({ q, stones, dex }: { q: string; stones: Record<string, string>; dex: ReturnType<typeof useApp>['dex'] }) {
  const { go } = useApp();
  const rows = useMemo(() => {
    const idx = dex.map((p) => ({ p, k: p.slug.replace(/-/g, '') }));
    return Object.entries(stones).map(([key, stone]) => { const suf = key.match(/mega([xyz])?$/)?.[1]?.toUpperCase(); const base = key.replace(/mega[xyz]?$/, ''); return { key, stone, suf, p: idx.find((x) => x.k === base)?.p || idx.filter((x) => base.startsWith(x.k)).sort((a, b) => b.k.length - a.k.length)[0]?.p }; }).filter((x) => x.p && /mega/.test(x.key)).sort((a, b) => a.p!.id - b.p!.id);
  }, [stones, dex]);
  const n = norm(q.trim());
  const list = rows.filter((r) => !n || norm(`${r.stone} ${r.p!.name}`).includes(n));
  return (
    <ul className="itemlist megas">{list.map((r) => <li key={r.key}><button type="button" onClick={() => { const f = r.p!.formList?.find(([id]) => id === `mega${(r.suf || '').toLowerCase()}`) || r.p!.formList?.find(([id]) => id.startsWith('mega')); if (f) sessionStorage.setItem('form', f[0]); go(`/pokemon/${r.p!.slug}`); }}><Ic slug={r.stone.toLowerCase().replace(/[^a-z0-9]+/g, '-')} /><div><b>{r.stone}</b><small>{r.p!.name}{r.suf ? ` ${r.suf}` : ''}</small></div><Sprite id={r.p!.id} size={44} mode="art" /></button></li>)}{!list.length && <Empty title="Nenhuma Mega Stone com esse nome" />}</ul>
  );
}

function Drops({ q }: { q: string }) {
  const { drops, byId, go, settings } = useApp();
  const [n, setN] = useState(30);
  const k = norm(q.trim());
  const list = useMemo(() => drops.filter((d) => !k || norm(`${d.en} ${d.pt}`).includes(k)).sort((a, b) => Number(norm(b.en) === k || norm(b.pt) === k) - Number(norm(a.en) === k || norm(a.pt) === k)), [drops, k]);
  useEffect(() => setN(30), [k]);
  return (
    <>
      <ul className="dropslist">{list.slice(0, n).map((d) => (
        <li key={d.en}><div className="dl-h"><Ic slug={d.en.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-')} /><div><b>{settings.lang === 'en' ? d.en : d.pt}</b>{d.pt !== d.en && <small>{settings.lang === 'en' ? d.pt : d.en}</small>}</div></div>
          <div className="dl-from">{d.from.filter((x, i, l) => l.findIndex((y) => y[0] === x[0]) === i).slice(0, k ? 40 : 6).map(([id, qty, ch], i) => { const p = byId.get(id); return p && <button key={`${id}${i}`} type="button" title={`${qty} por vez`} onClick={() => go(`/pokemon/${p.slug}/onde`)}><Sprite id={id} size={36} mode="art" /><span>{p.name}<small>{qty !== '1' ? `${qty}× · ` : ''}{ch}</small></span></button>; })}{!k && d.from.length > 6 && <small className="muted">e mais {d.from.length - 6}</small>}</div></li>
      ))}</ul>
      {n < list.length && <button type="button" className="btn" onClick={() => setN((x) => x + 40)}>Mostrar mais</button>}
      {!list.length && <Empty title="Nenhum Pokémon dropa isso">Confira a grafia ou tente o nome em inglês.</Empty>}
    </>
  );
}
