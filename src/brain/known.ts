/*
 * O que o app já aprendeu olhando a tela: o retrato de cada Pokémon que apareceu com o nome legível
 * e os apelidos vistos no PC. Serve para reconhecer quem está em campo quando o nome não ajuda.
 */
export interface Who { id: number; form: string }
export interface Known { faces: Record<string, string[]>; names: Record<string, Who> }
export const emptyKnown = (): Known => ({ faces: {}, names: {} });

const KEEP = 3, MOST = 400, SIDE = 12;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const decoded = new Map<string, Uint8Array>();
function pixels(s: string): Uint8Array {
  let a = decoded.get(s);
  if (!a) {
    a = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (decoded.size > 1500) decoded.clear();
    decoded.set(s, a);
  }
  return a;
}
/** Diferença média entre dois retratos (0 a 255), aceitando o modelo um pouco deslocado pela animação. */
export function faceDiff(a: string, b: string): number {
  const p = pixels(a), q = pixels(b);
  if (p.length !== SIDE * SIDE * 3 || q.length !== p.length) return 255;
  let best = 255;
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let d = 0, n = 0;
    for (let y = Math.max(0, dy); y < SIDE + Math.min(0, dy); y++) for (let x = Math.max(0, dx); x < SIDE + Math.min(0, dx); x++) {
      const i = (y * SIDE + x) * 3, j = ((y - dy) * SIDE + x - dx) * 3;
      for (const k of [0, 1, 2]) d += Math.abs(p[i + k] - q[j + k]);
      n += 3;
    }
    best = Math.min(best, d / n);
  }
  return best;
}

/** De quem é este retrato? Só responde quando um é bem mais parecido que todos os outros. */
export function whoseFace(face: string | null | undefined, k: Known): Who | undefined {
  if (!face) return undefined;
  let best = 255, next = 255, key = '';
  for (const [w, list] of Object.entries(k.faces)) {
    const d = Math.min(...list.map((f) => faceDiff(face, f)));
    if (d < best) { next = best; best = d; key = w; } else if (d < next) next = d;
  }
  if (best > 13 || next < best * 1.5 + 2) return undefined;
  const [id, form] = key.split('|');
  return { id: Number(id), form };
}
/** Guarda o retrato de quem foi lido com certeza. Devolve true se aprendeu algo. */
export function learnFace(face: string | null | undefined, who: Who, k: Known): boolean {
  if (!face) return false;
  const key = `${who.id}|${who.form}`, had = k.faces[key] || [];
  if (had.some((f) => faceDiff(f, face) < 6)) return false;
  delete k.faces[key]; // volta para o fim da fila: os mais antigos saem primeiro
  k.faces[key] = [...had, face].slice(-KEEP);
  const keys = Object.keys(k.faces);
  for (const old of keys.slice(0, Math.max(0, keys.length - MOST))) delete k.faces[old];
  return true;
}

export const byNick = (text: string, k: Known): Who | undefined => { const t = plain(text); return t.length > 1 && Object.hasOwn(k.names, t) ? k.names[t] : undefined; };
export function learnNick(nick: string, who: Who, k: Known): boolean {
  const t = plain(nick), had = byNick(nick, k);
  if (t.length < 2 || (had && had.id === who.id && had.form === who.form)) return false;
  k.names[t] = who;
  return true;
}
