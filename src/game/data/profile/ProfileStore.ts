import { LocalProfileRepository, type ProfileRepository } from './ProfileRepository';
import type { PlayerProfile } from './PlayerProfile';

export class ProfileStore {
  readonly player: PlayerProfile;

  constructor(private readonly repository: ProfileRepository = new LocalProfileRepository()) {
    this.player = repository.load();
  }

  save(): void { this.repository.save(this.player); }
}
