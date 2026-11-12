import type { LayoutStorage } from "react-resizable-panels";

// Pane sizes are a convenience: if storage is blocked (private window), fall back to the defaults.
export const safeStorage: LayoutStorage = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore: the layout simply is not remembered
    }
  },
};
