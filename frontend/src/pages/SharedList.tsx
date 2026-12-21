import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { type ShoppingList, type ListItem as ListItemType } from '../types';
import { useTranslation } from 'react-i18next';
import { useToastContext } from '../context/useToastContext';
import { useApiHealthContext } from '../context/useApiHealthContext';
import apiClient, { apiClientNoRedirect } from '../api/client';
import { useOfflineQueue } from '../hooks/useOfflineQueue';
import { useShowChecked } from '../hooks/useShowChecked';
import { useSortAlpha } from '../hooks/useSortAlpha';
import Header from '../components/Header';
import ListItem from '../components/ListItem';
import ItemForm from '../components/ItemForm';

const SharedList: React.FC = () => {
  const { shareCode } = useParams<{ shareCode: string }>();
  const { isConnected } = useApiHealthContext();
  const [list, setList] = useState<ShoppingList | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Show-checked filter, shared with ListDetail (same localStorage key)
  // NOTE: must be before the early returns below (rules of hooks)
  const [showChecked, setShowChecked] = useShowChecked();
  const [sortAlpha, setSortAlpha] = useSortAlpha();
  const initialFetchDone = useRef(false);
  const prevConnectedRef = useRef(isConnected);
  const syncAttemptedRef = useRef(false);
  const { t } = useTranslation();
  const { showToast } = useToastContext();

  const { enqueue, getPending, dequeue } = useOfflineQueue(shareCode ?? '');

  const fetchSharedList = useCallback(async (): Promise<void> => {
    try {
      setLoadingList(true);
      const response = await apiClient.get<ShoppingList>(`/lists/shared/${shareCode}`);
      setList(response.data);
    } catch (err) {
      console.error('Failed to fetch shared list:', err);
      setError(t('errors.list_not_found_or_public'));
    } finally {
      setLoadingList(false);
    }
  }, [shareCode, t]);

  const syncPendingChanges = useCallback(async (): Promise<void> => {
    const pending = getPending();
    if (pending.length === 0 || !shareCode || !list?.id) return;

    const tempIdMap: Record<string, string> = {};

    for (const change of pending) {
      try {
        switch (change.type) {
          case 'add': {
            const response = await apiClientNoRedirect.post<ListItemType>(
              `/lists/${list.id}/items`,
              {
                name: change.name,
                quantity: change.quantity,
                unit: change.unit,
                is_checked: change.is_checked ?? false,
              },
              { params: { share_code: shareCode } }
            );
            tempIdMap[change.tempId] = response.data.id;
            setList(prev => {
              if (!prev) return prev;
              const items = prev.items ?? [];
              const existingIndex = items.findIndex(item => item.id === change.tempId);
              if (existingIndex >= 0) {
                const newItems = [...items];
                newItems[existingIndex] = response.data;
                return { ...prev, items: newItems };
              }
              return { ...prev, items: [...items, response.data] };
            });
            break;
          }
          case 'toggle': {
            const realId = tempIdMap[change.itemId] || change.itemId;
            await apiClientNoRedirect.put(`/items/${realId}`, {
              is_checked: change.is_checked,
            }, { params: { share_code: shareCode } });
            break;
          }
          case 'edit': {
            const realId = tempIdMap[change.itemId] || change.itemId;
            await apiClientNoRedirect.put(`/items/${realId}`, {
              name: change.name,
              quantity: change.quantity,
              unit: change.unit,
            }, { params: { share_code: shareCode } });
            break;
          }
          case 'delete': {
            const realId = tempIdMap[change.itemId] || change.itemId;
            await apiClientNoRedirect.delete(`/items/${realId}`, {
              params: { share_code: shareCode },
            });
            break;
          }
        }
        dequeue(change.id);
      } catch (err: unknown) {
        // Check if this is an HTTP error with a status code
        const httpStatus =
          err && typeof err === 'object' && 'response' in err
            ? (err as { response: { status: number } }).response?.status
            : undefined;

        if (httpStatus === 404) {
          // Item was deleted by another user — remove from queue and continue
          console.warn('Item not found (likely deleted), removing from queue:', change);
          dequeue(change.id);
          continue;
        }

        if (httpStatus === 401) {
          // Auth token expired — notify user and stop
          console.error('Authentication failed during sync:', err);
          showToast(t('errors.session_expired'), 'error');
          return;
        }

        // Transient error (network, 500, etc.) — stop and retry later
        console.error('Failed to sync pending change, will retry later:', err, change);
        return;
      }
    }

    // After all changes synced, re-fetch to reconcile state
    await fetchSharedList();
  }, [shareCode, getPending, dequeue, list, fetchSharedList, showToast, t]);

  useEffect(() => {
    if (shareCode && !initialFetchDone.current) {
      initialFetchDone.current = true;
      fetchSharedList();
    }
  }, [shareCode, fetchSharedList]);

  // Sync pending changes when coming back online
  useEffect(() => {
    const wasOffline = !prevConnectedRef.current;
    prevConnectedRef.current = isConnected;

    if (wasOffline && isConnected) {
      syncPendingChanges();
    }
  }, [isConnected, syncPendingChanges]);

  // Sync pending changes once after initial list load
  useEffect(() => {
    if (!loadingList && list && isConnected && !syncAttemptedRef.current) {
      syncAttemptedRef.current = true;
      syncPendingChanges();
    }
  }, [loadingList, list, isConnected, syncPendingChanges]);

  const handleAddItem = async (
    name: string,
    quantity: number,
    unit: string,
    isChecked = false,
  ): Promise<void> => {
    if (!list) return;

    // Check for duplicate name (case-insensitive)
    const duplicate = (list.items ?? []).some(
      item => item.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (duplicate) {
      showToast(t('errors.item_name_exists'), 'error');
      return;
    }

    // Local-only temporary ID
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const newItem: ListItemType = {
      id: tempId,
      list_id: list.id,
      name,
      quantity,
      unit,
      is_checked: isChecked,
      sort_order: (list.items ?? []).length,
      created_at: new Date().toISOString(),
    };

    // Update UI immediately
    setList(prev => {
      if (!prev) return prev;
      return { ...prev, items: [...(prev.items ?? []), newItem] };
    });

    // Fire API in background — no revert on failure
    if (isConnected) {
      try {
        const response = await apiClientNoRedirect.post<ListItemType>(`/lists/${list.id}/items`, {
          name,
          quantity,
          unit,
          is_checked: isChecked,
        }, {
          params: { share_code: shareCode },
        });
        // Replace temp ID with real one from server
        setList(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            items: (prev.items ?? []).map(item =>
              item.id === tempId ? response.data : item
            ),
          };
        });
      } catch (err: unknown) {
        console.error('Failed to add item:', err);
        enqueue({ type: 'add', tempId, name, quantity, unit, is_checked: isChecked });
      }
    } else {
      // Queue the change for later sync
      enqueue({
        type: 'add',
        tempId,
        name,
        quantity,
        unit,
        is_checked: isChecked,
      });
    }
  };

  const handleToggleItem = async (
    itemId: string,
    isChecked: boolean
  ): Promise<void> => {
    if (!list) return;

    // Optimistically update UI using functional state
    setList(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        items: (prev.items ?? []).map(item =>
          item.id === itemId ? { ...item, is_checked: isChecked } : item
        )
      };
    });

    // Fire API in background if connected
    if (isConnected) {
      try {
        await apiClientNoRedirect.put(`/items/${itemId}`, {
          is_checked: isChecked,
        }, {
          params: { share_code: shareCode },
        });
      } catch (err: unknown) {
        console.error('Failed to update item:', err);
        enqueue({ type: 'toggle', itemId, is_checked: isChecked });
      }
    } else {
      // Queue the change for later sync
      enqueue({
        type: 'toggle',
        itemId,
        is_checked: isChecked,
      });
    }
  };

const handleDeleteItem = async (itemId: string): Promise<void> => {
  if (!list) return;

  // Remove item from local state immediately
  setList(prev => {
    if (!prev) return prev;
    return {
      ...prev,
      items: (prev.items ?? []).filter((item) => item.id !== itemId),
    };
  });

// Fire API in background
    if (isConnected) {
      try {
        await apiClientNoRedirect.delete(`/items/${itemId}`, {
          params: { share_code: shareCode },
        });
      } catch (err: unknown) {
        console.error('Failed to delete item:', err);
        enqueue({ type: 'delete', itemId });
      }
    } else {
      // Queue the change for later sync
      enqueue({
        type: 'delete',
        itemId,
      });
    }
  };

const handleEditItem = async (itemId: string, name: string, quantity: number, unit: string): Promise<void> => {
    if (!list) return;

    // Check for duplicate name (case-insensitive), excluding current item
    const duplicate = (list.items ?? []).some(
      item => item.id !== itemId && item.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (duplicate) {
      showToast(t('errors.item_name_exists'), 'error');
      return;
    }

    // Optimistically update UI using functional state
    setList(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        items: (prev.items ?? []).map(item =>
          item.id === itemId ? { ...item, name, quantity, unit } : item
        )
      };
    });

    // Fire API in background if connected
    if (isConnected) {
      try {
        await apiClientNoRedirect.put(`/items/${itemId}`, { name, quantity, unit }, {
          params: { share_code: shareCode },
        });
      } catch (err: unknown) {
        console.error('Failed to edit item:', err);
        enqueue({ type: 'edit', itemId, name, quantity, unit });
      }
    } else {
      // Queue the change for later sync
      enqueue({
        type: 'edit',
        itemId,
        name,
        quantity,
        unit,
      });
    }
  };

  if (loadingList) {
    return (
      <div className="page">
        <Header />
        <div className="loading-container">
          <div className="loading">{t('list.loading_list')}</div>
        </div>
      </div>
    );
  }

  if (error || !list) {
    return (
      <div className="page">
        <Header />
        <div className="loading-container">
          <div className="error-message">{error || t('errors.list_not_found')}</div>
        </div>
      </div>
    );
  }

  const checkedCount = (list.items ?? []).filter((item) => item.is_checked).length;
  const totalCount = (list.items ?? []).length;
  const progressLabel = t('list.checked_progress', { checkedCount, totalCount });

  const visibleItems = (list.items ?? [])
    .filter((item) => showChecked || !item.is_checked)
    .sort((a, b) =>
      sortAlpha
        ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        : a.sort_order - b.sort_order
    );

  return (
    <div className="page">
      <Header
        progress={{ checked: checkedCount, total: totalCount, label: progressLabel }}
        showCheckedToggle={{ checked: showChecked, onToggle: setShowChecked }}
        sortAlphaToggle={{ checked: sortAlpha, onToggle: setSortAlpha }}
      />
      <main className="main">
        <div className="page-header">
          <h1 className="page-title">{list.name}</h1>
          <span className="badge badge-shared">{t('list.shared_list_badge')}</span>
        </div>

        <div className="items-list">
          <ItemForm onSubmit={handleAddItem} />

          {(list.items ?? []).length === 0 ? (
            <div className="empty-state">
              <p>{t('item.no_items')}</p>
              <p>{t('item.add_first_item')}</p>
            </div>
          ) : !showChecked && visibleItems.length === 0 ? (
            /* All items are checked and filter is "show unchecked only" */
            <div className="empty-state">
              <p>{t('list.all_checked')}</p>
              <p>{t('item.add_first_item')}</p>
              <button
                onClick={() => setShowChecked(true)}
                className="btn btn-link">
                {t('list.show_all')}
              </button>
            </div>
          ) : (
            <>
              {visibleItems.map((item) => (
                <ListItem
                  key={item.id}
                  item={item}
                  onToggle={handleToggleItem}
                  onDelete={handleDeleteItem}
                  onEdit={handleEditItem}
                />
              ))}
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default SharedList;