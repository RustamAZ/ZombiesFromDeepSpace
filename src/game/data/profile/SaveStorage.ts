export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// Resolve localStorage inside the repositories' try blocks, including in private browsing.
export const browserStorage: SaveStorage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: key => localStorage.removeItem(key)
};
