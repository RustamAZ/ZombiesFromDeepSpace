const storageKey = 'kubotseh-simplified-graphics-v1';
type Listener = (simplified: boolean) => void;

class GraphicsSettings {
  private readonly listeners = new Set<Listener>();
  private current = false;

  constructor() {
    try { this.current = localStorage.getItem(storageKey) === 'true'; }
    catch { /* The setting still works for this session when storage is unavailable. */ }
  }

  get simplified(): boolean { return this.current; }

  setSimplified(simplified: boolean): void {
    if (simplified === this.current) return;
    this.current = simplified;
    try { localStorage.setItem(storageKey, String(simplified)); }
    catch { /* Keep the in-memory choice. */ }
    for (const listener of this.listeners) listener(simplified);
  }

  /** Apply the current mode immediately and return a cleanup function for the owner. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => { this.listeners.delete(listener); };
  }
}

export const graphicsSettings = new GraphicsSettings();
