import { useState } from 'react';

const STORAGE_KEY = 'showCheckedItems';

/**
 * "Show checked items" preference, shared across list pages and
 * persisted in localStorage. Default: show all (true).
 *
 * Must be called before any conditional early returns in the consuming
 * component (rules of hooks).
 */
export function useShowChecked(): [boolean, (show: boolean) => void] {
  const [showChecked, setShowChecked] = useState<boolean>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? true : stored === 'true';
  });

  const setShowCheckedPersisted = (show: boolean) => {
    setShowChecked(show);
    localStorage.setItem(STORAGE_KEY, String(show));
  };

  return [showChecked, setShowCheckedPersisted];
}
