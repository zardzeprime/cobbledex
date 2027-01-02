import type { FormatKey } from './brain/formats';
import { createContext, useContext } from 'react';
import type { RawScene } from './brain/reading';
import type { GameEvent, Talk } from './brain/sage';
import type { BrainDb } from './brain/builds';
import type { DropItem } from './brain/assistant';
import type { Fighter } from './brain/battle';
import type { Six } from './brain/builds';
import type { DexIndexItem, PokemonType } from './types/pokemon';
import { game, isCobblemon, type GameId } from './data/game';

/* ---------- configurações ---------- */
export type SpriteMode = 'cobblemon' | 'animated' | 'art';
export interface Settings {
  theme: 'dark' | 'light';
  lang: 'en' | 'pt'; // idioma dos nomes de golpes, habilidades, itens e tipos
  sprite: SpriteMode;
  game: GameId;
  gens: number[];
  capOn: boolean;
  cap: number;
  /** achou no servidor a TM de Spikes e Toxic Spikes? */ spikesTm: boolean;
}
export const DEFAULT_SETTINGS: Settings = { game: 'cobblemon', theme: 'dark', lang: 'en', sprite: 'cobblemon', gens: [1, 2, 3, 4, 5, 6, 7, 8, 9], capOn: false, cap: 50, spikesTm: false };

// Box, times e calculadora são separados por jogo; o Cobblemon mantém as chaves antigas.
const PER_GAME = /^(box|teams:v3|activeTeam|calc:.*)$/;
export const storeKey = (key: string) => `cobbledex:${key}${!isCobblemon && PER_GAME.test(key) ? `:${game.id}` : ''}`;

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(storeKey(key));
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(storeKey(key), JSON.stringify(value));
  } catch {
    /* sem espaço: segue só em memória */
  }
}

/* ---------- box e times ---------- */
/** O que a leitura da tela (ou a pessoa) sabe do próprio Pokémon */
export interface OwnSet { nature?: string; ability?: string; moves?: string[] }
export interface Owned { uid: string; pokemonId: number; form: string; level?: number; own?: OwnSet }
/** Mantém o formato salvo pela versão 3, com os campos novos opcionais. */
export interface Slot {
  uid: string;
  pokemonId: number;
  slug: string;
  name: string;
  variantKey: string;
  shiny?: boolean;
  abilityId: string;
  itemId: string; // id ou nome em inglês
  moves: string[];
  level?: number;
  nature?: string;
  evs?: Six;
  tera?: PokemonType | null;
}
export interface Team { id: string; name: string; slots: (Slot | null)[]; updatedAt: number; /** regra do time: só Pokémon deste tipo */ mono?: PokemonType; /** formato de liga: Ubers, OU… */ format?: FormatKey; /** hypercarry: o time é montado em volta de um só */ style?: 'carry'; carry?: { pokemonId: number; form: string } }
export const uid = () => Math.random().toString(36).slice(2, 10);
export const emptyTeam = (name = 'Time principal'): Team => ({ id: `team-${uid()}`, name, slots: [null, null, null, null, null, null], updatedAt: Date.now() });
export function loadTeams(): Team[] {
  const t = load<Team[]>('teams:v3', []);
  return Array.isArray(t) && t.length ? t.map((x) => ({ ...x, slots: Array.from({ length: 6 }, (_, i) => x.slots?.[i] ?? null) })) : [emptyTeam()];
}

/* ---------- rotas ---------- */
export type View = 'dex' | 'team' | 'calc' | 'items' | 'ai' | 'settings' | 'overlay';
export interface Route { view: View; slug?: string; tab?: string }
export function parseRoute(): Route {
  const [, a = '', b = '', c] = window.location.pathname.toLowerCase().split('/');
  if (a === 'pokemon' && b) return { view: 'dex', slug: decodeURIComponent(b), tab: c };
  if (a === 'time' || a === 'teambuilder') return { view: 'team' };
  if (a === 'calculadoras') return { view: 'calc', tab: b || undefined };
  if (a === 'typelab') return { view: 'calc', tab: 'tipos' };
  if (a === 'itens') return { view: 'items', tab: b || undefined };
  if (a === 'assistente') return { view: 'ai' };
  if (a === 'ajustes') return { view: 'settings' };
  if (a === 'overlay') return { view: 'overlay' };
  return { view: 'dex' };
}

/* ---------- ponte com o app de PC (desktop/preload.cjs) ---------- */
export interface ScanWord { text: string; conf: number; x: number; y: number; w: number; h: number; line: number }
export interface ScanResult { words: ScanWord[]; ms: number; at: number; auto: boolean; error?: string; scene?: RawScene | null }
export interface DesktopConfig {
  hotkeyScan: string;
  hotkeyOverlay: string;
  /** guarda na Box o que foi lido */
  hotkeySave: string;
  /** passa para o próximo Pokémon ou forma */
  hotkeyNext: string;
  /** liga a Pokédex de campo */
  hotkeyField: string;
  /** o Sábio conta como foi a sessão */
  hotkeySage: string;
  /** comenta em voz alta o que acontece no jogo */
  sage: boolean;
  sageVoice: boolean;
  sageVoiceName: string;
  sageVolume: number;
  sageTalk: Talk;
  /** guarda um print a cada leitura, para ajustar o reconhecimento */
  record: boolean;
  auto: boolean;
  autoSeconds: number;
  display: string;
  overlay: boolean;
  startup: boolean;
  llm: boolean;
  llmModel: string;
  /** jogo que não é o Cobblemon: lê a tela toda, com qualquer fonte */
  generic: boolean;
}
export interface UpdateStatus { state: 'idle' | 'checking' | 'available' | 'downloading' | 'installing' | 'none' | 'error'; current: string; version?: string; pct?: number; portable?: boolean }
/** Voz Alex, que roda neste PC depois de baixada. */
export interface VoiceStatus { state: 'none' | 'downloading' | 'ready' | 'error'; pct?: number }
/** Uma frase pronta para tocar. `fail`: não deu para gerar nenhuma. */
export interface VoicePart { id: number; url?: string; end?: boolean; fail?: boolean }
export interface DesktopApi {
  version: string;
  scan(): Promise<ScanResult>;
  onScan(cb: (r: ScanResult) => void): () => void;
  onCommand(cb: (c: 'save' | 'next' | 'report') => void): () => void;
  /** capturas, vitórias e avisos lidos do registro do Minecraft */
  onGame(cb: (e: GameEvent) => void): () => void;
  voiceStatus(): Promise<VoiceStatus>;
  onVoiceStatus(cb: (s: VoiceStatus) => void): () => void;
  voiceInstall(): void;
  voiceSay(id: number, text: string): void;
  voiceQuiet(): void;
  voiceWarm(list: string[]): void;
  onVoice(cb: (p: VoicePart) => void): () => void;
  /** liga ou desliga a Pokédex de campo */
  field(on: boolean): void;
  openShots(): void;
  onStatus(cb: (s: string) => void): () => void;
  getConfig(): Promise<DesktopConfig>;
  setConfig(c: Partial<DesktopConfig>): Promise<{ config: DesktopConfig; failedKeys: string[] }>;
  onConfig(cb: (c: DesktopConfig) => void): () => void;
  update(): Promise<UpdateStatus>;
  checkUpdate(): Promise<UpdateStatus>;
  /** baixa, instala e reabre */
  installUpdate(): void;
  onUpdate(cb: (s: UpdateStatus) => void): () => void;
  displays(): Promise<{ id: string; label: string }[]>;
  preview(): Promise<string | null>;
  toggleOverlay(on?: boolean): void;
  resizeOverlay(height: number): void;
  openMain(path: string): void;
  onNavigate(cb: (path: string) => void): () => void;
  memory(): Promise<number>;
  llmModels(): Promise<string[]>;
  llmAsk(messages: { role: string; content: string }[], onToken: (t: string) => void): Promise<string>;
}
export const desktop = (window as unknown as { cobble?: DesktopApi }).cobble;

/* ---------- contexto ---------- */
export interface App {
  dex: DexIndexItem[];
  byId: Map<number, DexIndexItem>;
  db: BrainDb;
  drops: DropItem[];
  settings: Settings;
  /** troca de jogo e recarrega */
  setGame: (id: GameId) => void;
  setSettings(p: Partial<Settings>): void;
  levelCap?: number;
  route: Route;
  go(path: string): void;
  favs: number[];
  toggleFav(id: number): void;
  box: Owned[];
  setBox(f: (b: Owned[]) => Owned[]): void;
  addToBox(id: number, form?: string, level?: number, own?: OwnSet): boolean;
  teams: Team[];
  team: Team;
  setTeams(t: Team[], activeId?: string): void;
  patchTeam(f: (t: Team) => Team): void;
  addToTeam(id: number, form?: string, buildIdx?: number): Promise<void>;
  toast(msg: string): void;
  lastScan: ScanResult | null;
  sendToCalc(f: Fighter, side: 'a' | 'b'): void;
}
export const Ctx = createContext<App>(null as unknown as App);
export const useApp = () => useContext(Ctx);

/* ---------- nomes ---------- */
export const moveName = (db: BrainDb, id: string, lang: 'en' | 'pt' = 'en') => {
  const m = db.moves[id];
  return m ? (lang === 'en' ? m[8] || m[0] : m[0]) : id;
};
export const abilityName = (db: BrainDb, id: string, lang: 'en' | 'pt' = 'en') => {
  const a = db.abilities[id];
  return a ? (lang === 'en' ? a[3] || a[0] : a[0]) : id;
};
export const dexNum = (id: number) => `#${String(id).padStart(4, '0')}`;
