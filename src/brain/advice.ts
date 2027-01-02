import { hitsOf, type Fighter, type Hit } from './battle';
import type { BrainDb } from './builds';

/* Qual dos golpes que a pessoa tem na mão é o melhor agora. */
export interface MoveRow extends Partial<Hit> { move: string; /** golpe de status, sem dano */ status: boolean; /** o tipo do alvo anula */ none: boolean }
export interface MoveAdvice { rows: MoveRow[]; best: MoveRow | null; /** nem o melhor incomoda */ weak: boolean }

const ids = (s: string) => new Set(s.split(' '));
/** cobram caro ou demoram: só ganham quando a diferença é grande */
const COSTLY = ids('explosion selfdestruct mistyexplosion finalgambit memento hyperbeam gigaimpact frenzyplant blastburn hydrocannon rockwrecker roaroftime prismaticlaser eternabeam meteorassault steelbeam mindblown chloroblast');
const SLOW = ids('solarbeam solarblade skyattack skullbash razorwind meteorbeam electroshot geomancy freezeshock iceburn futuresight doomdesire fly dig dive bounce phantomforce shadowforce focuspunch dreameater belch lastresort');

export function adviseMove(me: Fighter, foe: Fighter, moves: string[], db: BrainDb, o: { hpPct?: number; faster?: boolean | null } = {}): MoveAdvice {
  const hp = o.hpPct && o.hpPct < 100 ? Math.max(1, o.hpPct) : undefined;
  const hits = new Map(hitsOf({ ...me, moves }, foe, db, { defHpPct: hp }).map((h) => [h.move, h]));
  const rows: MoveRow[] = moves.map((move) => { const h = hits.get(move), status = db.moves[move]?.[2] === 'T'; return { ...h, move, status, none: !status && !!h && h.max <= 0 }; });
  const worth = (r: MoveRow) => {
    if (!r.max) return 0;
    const m = db.moves[r.move], sure = Math.min(100, m[4] || 100) / 100, first = (m[6] || 0) > 0;
    const dealt = (Math.min(100, r.min!) + Math.min(100, r.max)) / 2;
    // derrubar já vale mais que qualquer dano; agir antes conta quando o outro é mais rápido
    return (dealt + (r.min! >= 100 ? 25 + (first && o.faster === false ? 15 : 0) : 0)) * sure * (COSTLY.has(r.move) ? 0.5 : SLOW.has(r.move) ? 0.6 : 1);
  };
  const best = rows.filter((r) => worth(r) > 0).sort((a, b) => worth(b) - worth(a) || (db.moves[b.move][3] || 0) - (db.moves[a.move][3] || 0))[0] || null;
  return { rows, best, weak: !best || (best.hits || 99) > 6 };
}
