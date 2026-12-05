import { PlayerProfile } from './PlayerProfile';
import type { PlayerProfileData } from './PlayerProfileData';

export interface ProfileRepository {
  load(): PlayerProfile;
  save(profile: PlayerProfile): void;
}

export class LocalProfileRepository implements ProfileRepository {
  constructor(private readonly key = 'kubotseh-profile-v1') {}

  load(): PlayerProfile {
    try {
      const stored = localStorage.getItem(this.key);
      const data: PlayerProfileData | null = stored ? JSON.parse(stored) : null;
      return new PlayerProfile(data ?? undefined);
    } catch {
      return new PlayerProfile();
    }
  }

  save(profile: PlayerProfile): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(profile.serialize()));
    } catch {
      // The store keeps the current session playable when browser storage is unavailable.
    }
  }
}
