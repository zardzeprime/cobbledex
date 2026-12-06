export interface TeamSlotData {
  uid: string;
  pokemonId: number;
  slug: string;
  name: string;
  variantKey: string; // 'base' or form.id
  shiny: boolean;
  abilityId: string;
  itemId: string; // id or name from itemsCatalog
  moves: [string, string, string, string];
}

export interface SavedTeam {
  id: string;
  name: string;
  slots: (TeamSlotData | null)[];
  updatedAt: number;
}

const TEAMS_STORAGE_KEY = 'cobbledex:teams:v3';
const ACTIVE_TEAM_KEY = 'cobbledex:activeTeamId:v3';

export function createEmptyTeam(name = 'Time Principal'): SavedTeam {
  return {
    id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    slots: [null, null, null, null, null, null],
    updatedAt: Date.now()
  };
}

export function getStoredTeams(): SavedTeam[] {
  try {
    const raw = localStorage.getItem(TEAMS_STORAGE_KEY);
    if (!raw) return [createEmptyTeam('Time Principal')];
    const parsed = JSON.parse(raw) as SavedTeam[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createEmptyTeam('Time Principal')];
    }
    return parsed.map((t) => ({
      ...t,
      slots: Array.from({ length: 6 }, (_, i) => t.slots?.[i] ?? null)
    }));
  } catch {
    return [createEmptyTeam('Time Principal')];
  }
}

export function saveTeams(teams: SavedTeam[]): void {
  try {
    localStorage.setItem(TEAMS_STORAGE_KEY, JSON.stringify(teams));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredActiveTeamId(teams: SavedTeam[]): string {
  try {
    const id = localStorage.getItem(ACTIVE_TEAM_KEY);
    if (id && teams.some((t) => t.id === id)) return id;
  } catch {
    // Ignore
  }
  return teams[0]?.id || '';
}

export function saveActiveTeamId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_TEAM_KEY, id);
  } catch {
    // Ignore
  }
}
