type PlayerProfileV1 = {
  version: 1;
  gold: number;
  experience: number;
  tutorialCompleted?:boolean;
  trophies?: {slots:(string|null)[]; pending:string|null};
};

export const playerProfileVersion = 2;

export type PlayerProfileData = Omit<PlayerProfileV1, 'version'> & {
  version: typeof playerProfileVersion;
  level: number;
  unlockedModules: string[];
  incubatorQuestCompleted?: boolean;
};

function upgradeV1(data: PlayerProfileV1): PlayerProfileData {
  return { ...data, version: playerProfileVersion, level: 1, unlockedModules: [] };
}

export function newPlayerData(): PlayerProfileData {
  return { version: playerProfileVersion, gold: 0, experience: 0, level: 1, unlockedModules: [] };
}

/** Unknown or damaged saves must survive even if the game later autosaves on pagehide. */
export function readPlayerData(value: unknown): PlayerProfileData | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const data = value as Record<string, unknown>;
  if (!('gold' in data || 'experience' in data || 'tutorialCompleted' in data || 'trophies' in data)) return;
  const { gold = 0, experience = 0, tutorialCompleted, trophies } = data;
  if (typeof gold !== 'number' || !Number.isFinite(gold) ||
      typeof experience !== 'number' || !Number.isFinite(experience) ||
      (tutorialCompleted !== undefined && typeof tutorialCompleted !== 'boolean')) return;

  const base: PlayerProfileV1 = { version: 1, gold, experience, tutorialCompleted };
  if (trophies !== undefined) {
    if (!trophies || typeof trophies !== 'object' || !('slots' in trophies) ||
        !Array.isArray(trophies.slots)) return;
    const pending = 'pending' in trophies ? trophies.pending : null;
    if ((pending !== null && typeof pending !== 'string') ||
        !trophies.slots.every(id => id === null || typeof id === 'string')) return;
    base.trophies = { slots: trophies.slots, pending };
  }

  switch (data.version) {
    case undefined:
    case 1:
      if ('level' in data || 'unlockedModules' in data) return;
      return upgradeV1(base);
    case playerProfileVersion: {
      const { level, unlockedModules, incubatorQuestCompleted } = data;
      if (data.gold === undefined || data.experience === undefined ||
          (incubatorQuestCompleted !== undefined && typeof incubatorQuestCompleted !== 'boolean') ||
          typeof level !== 'number' || !Number.isSafeInteger(level) || level < 1 ||
          !Array.isArray(unlockedModules) ||
          !unlockedModules.every(id => typeof id === 'string' && id.length > 0)) return;
      return { ...base, version: playerProfileVersion, level, unlockedModules, incubatorQuestCompleted };
    }
    default:
      return;
  }
}
