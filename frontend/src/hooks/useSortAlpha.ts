import { useState } from 'react';

const STORAGE_KEY = 'sortItemsAlphabetically';

/**
 * "Sort items A-Z" preference, shared across list pages and
 * persisted in localStorage. Default: original order (false).
 *
 * Must be called before any conditional early returns in the consuming
 * component (rules of hooks).
 */
export function useSortAlpha(): [boolean, (value: boolean) => void] {
  const [sortAlpha, setSortAlpha] = useState<boolean>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'true';
  });

  const setSortAlphaPersisted = (value: boolean) => {
    setSortAlpha(value);
    localStorage.setItem(STORAGE_KEY, String(value));
  };

  return [sortAlpha, setSortAlphaPersisted];
}
