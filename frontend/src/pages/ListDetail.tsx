import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import { useToastContext } from '../context/useToastContext';
import { useApiHealthContext } from '../context/useApiHealthContext';
import { type ShoppingList, type ListItem as ListItemType } from '../types';
import apiClient, { generateShareLink, apiClientNoRedirect } from '../api/client';
import { useOfflineQueue } from '../hooks/useOfflineQueue';
import { useShowChecked } from '../hooks/useShowChecked';
import { useSortAlpha } from '../hooks/useSortAlpha';
import Header from '../components/Header';
import ListItem from '../components/ListItem';
import ItemForm from '../components/ItemForm';
import ListForm from '../components/ListForm';
import ShareModal from '../components/ShareModal';

const ListDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, loading } = useAuth();
  const { showToast } = useToastContext();
  const { t } = useTranslation();
  const { isConnected } = useApiHealthContext();
  const navigate = useNavigate();
  const [list, setList] = useState<ShoppingList | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);

  // Preferred filter: remembered in localStorage; default = show all (true)
  // NOTE: must be before the early returns below (rules of hooks)
  const [showChecked, setShowChecked] = useShowChecked();
  const [sortAlpha, setSortAlpha] = useSortAlpha();
  const initialFetchDone = useRef(false);
  const prevConnectedRef = useRef(isConnected);
  const syncAttemptedRef = useRef(false);

  const { enqueue, getPending, dequeue } = useOfflineQueue(id ?? '');

  const fetchList = useCallback(async (): Promise<void> => {
    try {
      setLoadingList(true);
      const response = await apiClient.get<ShoppingList>(`/lists/${id}`);
      setList(response.data);
    } catch (err) {
      console.error('Failed to fetch list:', err);
      showToast(t('errors.failed_to_load_list'), 'error');
    } finally {
      setLoadingList(false);
    }
  }, [id, showToast, t]);

  const syncPendingChanges = useCallback(async (): Promise<void> => {
    const pending = getPending();
    if (pending.length === 0 || !id) return;

    const tempIdMap: Record<string, string> = {};

    for (const change of pending) {
      try {
        switch (change.type) {
          case 'add': {
            const response = await apiClientNoRedirect.post<ListItemType>(
              `/lists/${id}/items`,
              {
                name: change.name,
                quantity: change.quantity,
                unit: change.unit,
                is_checked: change.is_checked ?? false,
              }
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
            });
            break;
          }
          case 'edit': {
            const realId = tempIdMap[change.itemId] || change.itemId;
            await apiClientNoRedirect.put(`/items/${realId}`, {
              name: change.name,
              quantity: change.quantity,
              unit: change.unit,
            });
            break;
          }
          case 'delete': {
            const realId = tempIdMap[change.itemId] || change.itemId;
            await apiClientNoRedirect.delete(`/items/${realId}`);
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
    await fetchList();
  }, [id, getPending, dequeue, fetchList, showToast, t]);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      navigate('/login');
    }
  }, [loading, isAuthenticated, navigate]);

  useEffect(() => {
    if (isAuthenticated && id && !initialFetchDone.current) {
      initialFetchDone.current = true;
      fetchList();
    }
  }, [isAuthenticated, id, fetchList]);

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
        const response = await apiClientNoRedirect.post<ListItemType>(`/lists/${list.id}/items`, { name, quantity, unit, is_checked: isChecked });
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
      } catch (err) {
        console.error('Failed to add item:', err);
        enqueue({ type: 'add', tempId, name, quantity, unit, is_checked: isChecked });
      }
    } else {
      enqueue({ type: 'add', tempId, name, quantity, unit, is_checked: isChecked });
    }
  };

  const handleAddItems = async (
    items: Array<{ name: string; quantity: number; unit: string; isChecked?: boolean }>,
  ): Promise<void> => {
    if (!list) return;

    // Defensive: skip anything already in the list (race-safe with the popup).
    const existingNamesLower = new Set(
      (list.items ?? []).map((item) => item.name.trim().toLowerCase()),
    );
    const toAdd = items.filter(
      (item) => !existingNamesLower.has(item.name.trim().toLowerCase()),
    );
    if (toAdd.length === 0) return;

    const currentLength = (list.items ?? []).length;

    // Build optimistic temp items with incremental sort_order.
    const tempItems = toAdd.map((item, i) => {
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const newItem: ListItemType = {
        id: tempId,
        list_id: list.id,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        is_checked: item.isChecked ?? false,
        sort_order: currentLength + i,
        created_at: new Date().toISOString(),
      };
      return { tempId, item: newItem };
    });

    // Optimistic UI update — append all temp items at once.
    setList((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: [...(prev.items ?? []), ...tempItems.map((t) => t.item)],
      };
    });

    // Fire API for each item concurrently, replace temp ID with real one on success,
    // enqueue for offline sync on failure.
    const results = await Promise.allSettled(
      tempItems.map(({ tempId, item }) =>
        apiClientNoRedirect
          .post<ListItemType>(`/lists/${list.id}/items`, {
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            is_checked: item.is_checked,
          })
          .then((response) => ({ tempId, response })),
      ),
    );

    results.forEach((result, i) => {
      const tempId = tempItems[i].tempId;
      if (result.status === 'fulfilled') {
        setList((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            items: (prev.items ?? []).map((it) =>
              it.id === tempId ? result.value.response.data : it,
            ),
          };
        });
      } else {
        console.error('Failed to add item:', toAdd[i].name, result.reason);
        enqueue({
          type: 'add',
          tempId,
          name: toAdd[i].name,
          quantity: toAdd[i].quantity,
          unit: toAdd[i].unit,
          is_checked: toAdd[i].isChecked,
        });
      }
    });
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
        });
      } catch (err: unknown) {
        console.error('Failed to update item:', err);
        enqueue({ type: 'toggle', itemId, is_checked: isChecked });
      }
    } else {
      enqueue({ type: 'toggle', itemId, is_checked: isChecked });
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
        await apiClientNoRedirect.delete(`/items/${itemId}`);
      } catch (err) {
        console.error('Failed to delete item:', err);
        enqueue({ type: 'delete', itemId });
      }
    } else {
      enqueue({ type: 'delete', itemId });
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
        await apiClientNoRedirect.put(`/items/${itemId}`, { name, quantity, unit });
      } catch (err: unknown) {
        console.error('Failed to edit item:', err);
        enqueue({ type: 'edit', itemId, name, quantity, unit });
      }
    } else {
      enqueue({ type: 'edit', itemId, name, quantity, unit });
    }
  };

  const handleUpdateList = async (name: string): Promise<void> => {
    if (!list) return;

    try {
      const response = await apiClient.put<ShoppingList>(`/lists/${list.id}`, {
        name,
      });
      // The PUT response (ShoppingListResponse) has no `items` field, so merge
      // only the returned fields to avoid dropping existing items from state.
      setList((prev) => (prev ? { ...prev, name: response.data.name, updated_at: response.data.updated_at } : prev));
      setShowEditForm(false);
    } catch (err) {
      console.error('Failed to update list:', err);
      showToast(t('errors.failed_to_update_list'), 'error');
    }
  };

  const handleGenerateShareLink = async (): Promise<string | null> => {
    if (!list) return null;

    try {
      const shareCode = await generateShareLink(list.id);
      setList((prev) => prev ? { ...prev, share_code: shareCode } : null);
      return shareCode;
    } catch (err) {
      console.error('Failed to generate share link:', err);
      showToast(t('errors.failed_to_generate_share_link'), 'error');
      return null;
    }
  };

  if (loading || !isAuthenticated) {
    return (
      <div className="page">
        <Header />
        <div className="loading-container">
          <div className="loading">{t('common.loading')}</div>
        </div>
      </div>
    );
  }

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

  if (!list) {
    return (
      <div className="page">
        <Header />
        <main className="main">
          <div className="empty-state error-state">
            <p>{t('errors.failed_to_load_list')}</p>
          </div>
        </main>
      </div>
    );
  }

  const checkedCount = (list.items ?? []).filter((item) => item.is_checked).length;
  const totalCount = (list.items ?? []).length;
  const progressLabel = t('list.checked_progress', { checkedCount, totalCount });

  const handleToggleShowChecked = (v: boolean) => {
    setShowChecked(v); // hook persists to localStorage
  };

  // Items visible under the current filter:
  //   showChecked=true → everything (checked + unchecked) is visible
  //   showChecked=false → only unchecked items are visible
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
        showCheckedToggle={{ checked: showChecked, onToggle: handleToggleShowChecked }}
        sortAlphaToggle={{ checked: sortAlpha, onToggle: setSortAlpha }}
      />
      <main className="main">
        <div className="page-header page-header--compact">
          <button onClick={() => navigate('/')} className="btn btn-back">
            {t('list.back_arrow')}
          </button>
          <h1 className="page-title">{list.name}</h1>
          <button
            onClick={() => setShowShareModal(true)}
            className="btn btn-secondary"
            disabled={!isConnected}
          >
            {t('list.share')}
          </button>
        </div>

        {showEditForm ? (
          <div className="card form-card">
            <ListForm
              initialData={list}
              onSubmit={handleUpdateList}
              onCancel={() => setShowEditForm(false)}
            />
          </div>
        ) : (
          <button
            onClick={() => setShowEditForm(true)}
            className="btn btn-link edit-list-btn"
            disabled={!isConnected}
          >
            {t('list.edit_list_name')}
          </button>
        )}

        <div className="items-list">
          <ItemForm
          onSubmit={handleAddItem}
          onSubmitMultiple={handleAddItems}
          existingItemNames={(list.items ?? []).map((item) => item.name)}
        />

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
                onClick={() => handleToggleShowChecked(true)}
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

        <ShareModal
          isOpen={showShareModal}
          shareCode={list.share_code}
          onClose={() => setShowShareModal(false)}
          onGenerateShareLink={handleGenerateShareLink}
        />
      </main>
    </div>
  );
};

export default ListDetail;