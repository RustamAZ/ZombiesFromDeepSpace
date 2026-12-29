export const languages = [
  { code: 'ru', name: 'Русский' },
  { code: 'en', name: 'English' }
] as const;

export type Language = typeof languages[number]['code'];
const storageKey = 'kubotseh-language-v1';

class LanguageSettings {
  private current: Language = 'ru';
  private readonly listeners = new Set<(language: Language) => void>();

  constructor() {
    try {
      const saved = localStorage.getItem(storageKey);
      this.current = languages.find(language => language.code === saved)?.code ?? 'ru';
    } catch { /* Use Russian when storage is unavailable. */ }
  }

  get language(): Language { return this.current; }

  applyDefault(language: Language): void {
    try { if (localStorage.getItem(storageKey)) return; } catch { /* Session only. */ }
    this.current = language;
    for (const listener of this.listeners) listener(language);
  }

  set(language: Language): void {
    if (language === this.current) return;
    this.current = language;
    try { localStorage.setItem(storageKey, language); } catch { /* Keep the session choice. */ }
    for (const listener of this.listeners) listener(language);
  }

  subscribe(listener: (language: Language) => void): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => { this.listeners.delete(listener); };
  }
}

export const languageSettings = new LanguageSettings();
