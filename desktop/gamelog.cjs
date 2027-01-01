// Acompanha o registro do Minecraft (logs/latest.log) para saber de capturas, vitórias e avisos do servidor.
// Só lê, e só reage a mensagens do próprio jogo: conversa de jogadores é ignorada e nada é guardado ou enviado.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const NAME = "([^\\n\\\\]{2,24}?)";
const CHAT = /^\[[^\]]*\] \[[^\]]*\]: (?:\[System\] )?\[CHAT\] (.*?)\r?$/;
const USER = /\bSetting user: (\w{2,16})/;
const rx = (s) => new RegExp(s);
const R = {
  comboStart: rx(`^Combo de ${NAME} começou\\.`),
  combo: rx(`^Combo (\\d+)x · ${NAME}\\s*$`),
  stored: rx(`^Your party was full! ${NAME} has been added to Your PC\\.`),
  storedPt: rx(`^Seu time est(?:á|ava) cheio! ${NAME} foi (?:adicionado|enviado)`),
  echo: rx(`^✔ Você capturou seu Eco: ${NAME}\\.`),
  xp: /^\+ [\d.,]+ XP \((Captura|Derrota|Evolução)\)/,
  fled: /^The battle was fled\.$/,
  lost: /^✕ Você foi derrotado\./,
  raid: /^✔ Vitória! A raid foi concluída/,
  won: /^\\nCAIXA ABERTA! • Recompensa\\nVocê ganhou: (\d+)x ([^\\]{2,40})\\n$/,
  found: /^✔ Você encontrou (\d+)x (.{2,40}) em uma Poké Bola\.$/,
  bought: /^Compra realizada! Você comprou (?:(\d+)x )?(.{2,40}) por \$[\d.,]+\.?$/,
  cup: /^✔ (\w{2,16}) derrotou (\w{2,16}) •/,
  mine: rx(`^(?:\\\\n|\\s)*★ O ${NAME} é seu!`),
  alert: rx(`^\\\\n(ULTRA BEAST|LENDÁRIO|MÍTICO|PARADOXO) • ${NAME}\\\\nApareceu perto de (\\w{2,16})`)
};

/** Transforma linhas do registro em acontecimentos. `now` vem de fora para os testes. */
function createParser(emit) {
  let me = '', last = null, combo = 0, waiting = null;
  const fresh = (now, ms) => last && now - last.at < ms;
  const flush = (now) => {
    // foi para o PC sem ganhar XP de captura: pode ser ovo, troca ou servidor sem esse aviso
    if (waiting && now - waiting.at > 3000) { emit({ type: 'stored', name: waiting.name }); waiting = null; }
  };
  const line = (raw, now = Date.now()) => {
    const u = raw.match(USER);
    if (u) { me = u[1]; return; }
    const c = raw.match(CHAT);
    if (!c) return;
    const t = c[1];
    flush(now);
    let m;
    if ((m = t.match(R.comboStart))) { last = { name: m[1], at: now }; combo = 1; return; }
    if ((m = t.match(R.combo))) { last = { name: m[2], at: now }; combo = Number(m[1]); return; }
    if ((m = t.match(R.echo))) { last = { name: m[1], at: now }; return; }
    if ((m = t.match(R.stored) || t.match(R.storedPt))) { last = { name: m[1], at: now }; waiting = { name: m[1], at: now }; return; }
    if ((m = t.match(R.xp))) {
      if (m[1] === 'Derrota') emit({ type: 'defeat' });
      else if (m[1] === 'Evolução') emit({ type: 'evolve' });
      else { emit({ type: 'capture', name: fresh(now, 15_000) ? last.name : undefined, combo }); last = null; waiting = null; }
      return;
    }
    if (R.fled.test(t)) { emit({ type: 'fled' }); return; }
    if (R.lost.test(t)) { emit({ type: 'lost' }); return; }
    if (R.raid.test(t)) { emit({ type: 'raid' }); return; }
    for (const how of ['won', 'found', 'bought']) if ((m = t.match(R[how]))) { emit({ type: 'item', how, n: Number(m[1]) || 1, name: m[2].trim() }); return; }
    if ((m = t.match(R.cup))) {
      const [w, l] = [m[1], m[2]].map((x) => !!me && x.toLowerCase() === me.toLowerCase());
      if (w || l) emit({ type: 'match', won: w });
      return;
    }
    if ((m = t.match(R.mine))) { emit({ type: 'alert', kind: '', name: m[1], mine: true }); return; }
    if ((m = t.match(R.alert))) emit({ type: 'alert', kind: m[1], name: m[2], mine: !!me && m[3].toLowerCase() === me.toLowerCase() });
  };
  return { line, flush };
}

const list = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(d, e.name)); } catch { return []; } };

/** Registros de todos os launchers conhecidos, sem varrer o disco. */
function candidates(home = os.homedir(), roaming = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')) {
  const games = [path.join(roaming, '.minecraft')];
  for (const d of list(roaming)) games.push(...list(path.join(d, 'instances')).flatMap((i) => [i, path.join(i, '.minecraft'), path.join(i, 'minecraft')]), ...list(path.join(d, 'profiles')));
  games.push(...list(path.join(home, 'curseforge', 'minecraft', 'Instances')));
  return games.map((g) => path.join(g, 'logs', 'latest.log'));
}
/** O registro mexido por último. */
function newest(files) {
  let best = null;
  for (const file of files) { try { const { mtimeMs } = fs.statSync(file); if (!best || mtimeMs > best.at) best = { file, at: mtimeMs }; } catch { /* launcher sem esse jogo */ } }
  return best;
}

const MAX = 512 * 1024;
/** Segue o registro do jogo aberto. Devolve a função que para. */
function watch(emit, { files = candidates, every = 500 } = {}) {
  let file = '', pos = 0, rest = Buffer.alloc(0), grew = 0, looked = 0, alive = 0, timer = null, stopped = false;
  let parser = createParser(emit);
  const open = (f) => {
    file = f;
    rest = Buffer.alloc(0);
    parser = createParser(emit);
    const fd = fs.openSync(f, 'r');
    try {
      // o começo diz quem está jogando; o que já aconteceu não interessa
      const head = Buffer.alloc(64 * 1024), n = fs.readSync(fd, head, 0, head.length, 0);
      for (const l of head.toString('utf8', 0, n).split(/\r?\n/)) if (USER.test(l)) parser.line(l);
      pos = fs.fstatSync(fd).size;
    } finally { fs.closeSync(fd); }
  };
  const tick = () => {
    const now = Date.now();
    try {
      if (now - looked > 30_000 && now - grew > 30_000) { looked = now; const n = newest(files()); if (n && n.file !== file) open(n.file); }
      if (file) {
        const fd = fs.openSync(file, 'r');
        try {
          const { size } = fs.fstatSync(fd);
          if (size < pos) { pos = 0; rest = Buffer.alloc(0); } // o jogo abriu de novo
          if (size > pos) {
            if (size - pos > MAX) { pos = size - MAX; rest = Buffer.alloc(0); }
            const buf = Buffer.alloc(size - pos), n = fs.readSync(fd, buf, 0, buf.length, pos);
            pos += n;
            grew = now;
            const all = Buffer.concat([rest, buf.subarray(0, n)]), end = all.lastIndexOf(10);
            rest = Buffer.from(all.subarray(end + 1));
            if (rest.length > MAX) rest = Buffer.alloc(0);
            if (end >= 0) for (const l of all.toString('utf8', 0, end).split(/\r?\n/)) parser.line(l, now);
            if (now - alive > 60_000) { alive = now; emit({ type: 'playing' }); }
          }
        } finally { fs.closeSync(fd); }
      }
      parser.flush(now);
    } catch { file = ''; /* apagado ou trocado: procura de novo */ }
    if (!stopped) { timer = setTimeout(tick, every); timer.unref?.(); }
  };
  tick();
  return () => { stopped = true; clearTimeout(timer); };
}

module.exports = { createParser, candidates, newest, watch };
