import { PlayerProfile } from './PlayerProfile';
import { readPlayerData } from './PlayerProfileData';
import { browserStorage, type SaveStorage } from './SaveStorage';

export const profileKey = 'kubotseh-profile-v1';

export interface ProfileRepository {
  load(): PlayerProfile;
  save(profile: PlayerProfile): void;
}

export class LocalProfileRepository implements ProfileRepository {
  private loadFailed = false;
  // Keep the original key across schema upgrades. The version lives inside the document.
  constructor(private readonly key = profileKey, private readonly storage: SaveStorage = browserStorage) {}

  load(): PlayerProfile {
    try {
      const stored = this.storage.getItem(this.key);
      const data = stored === null ? undefined : readPlayerData(JSON.parse(stored));
      this.loadFailed = stored !== null && !data;
      return new PlayerProfile(data);
    } catch {
      this.loadFailed = true;
      return new PlayerProfile();
    }
  }

  save(profile: PlayerProfile): void {
    if (this.loadFailed) return;
    try {
      // Another tab may have upgraded the save since this session started.
      const stored = this.storage.getItem(this.key);
      if (stored !== null && !readPlayerData(JSON.parse(stored))) return;
      this.storage.setItem(this.key, JSON.stringify(profile.serialize()));
    } catch {
      // The store keeps the current session playable when browser storage is unavailable.
    }
  }
}
