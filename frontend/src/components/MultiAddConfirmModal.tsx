import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { UNIT_OPTIONS } from '../constants';
import './MultiAddConfirmModal.css';

export interface DetectedItem {
  name: string;
  quantity: number;
  unit: string;
  isDuplicate: boolean;
  isChecked?: boolean;
}

interface MultiAddConfirmModalProps {
  isOpen: boolean;
  items: DetectedItem[];
  onQuantityChange: (index: number, quantity: number) => void;
  onUnitChange: (index: number, unit: string) => void;
  onRemove: (index: number) => void;
  onConfirm: (items: Array<{ name: string; quantity: number; unit: string; isChecked?: boolean }>) => void;
  onCancel: () => void;
}

const MultiAddConfirmModal: React.FC<MultiAddConfirmModalProps> = ({
  isOpen,
  items,
  onQuantityChange,
  onUnitChange,
  onRemove,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  const addableCount = items.filter(item => !item.isDuplicate).length;

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const handleConfirm = (): void => {
    const toAdd = items.filter(item => !item.isDuplicate);
    onConfirm(
      toAdd.map(({ name, quantity, unit, isChecked }) => ({ name, quantity, unit, isChecked })),
    );
  };

  return (
    <div
      className="modal-overlay"
      onClick={onCancel}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="multi-add-title"
      aria-describedby="multi-add-message"
    >
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="multi-add-title" className="modal-title">
            {t('item.add_multiple_title')}
          </h2>
          <button onClick={onCancel} className="modal-close">
            ×
          </button>
        </div>

        <div className="modal-content">
          <p id="multi-add-message">
            {t('item.detected_items', { count: items.length })}
          </p>

          <div className="multi-add-list">
            {items.map((item, index) => (
              <div
                key={item.name}
                className={`multi-add-row ${
                  item.isDuplicate ? 'multi-add-row--duplicate' : ''
                }`}
              >
                <span className="multi-add-name">{item.name}</span>
                {item.isChecked && (
                  <span className="multi-add-checked" aria-label="checked">✓</span>
                )}
                {item.isDuplicate && (
                  <span className="multi-add-badge">{t('item.duplicate')}</span>
                )}
                {!item.isDuplicate && (
                  <>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={String(item.quantity)}
                      onChange={(e) => onQuantityChange(index, clampQty(e.target.value))}
                      className="form-input multi-add-quantity"
                      aria-label={`${t('item.quantity_aria')} ${item.name}`}
                    />
                    <select
                      value={item.unit}
                      onChange={(e) => onUnitChange(index, e.target.value)}
                      className="form-input multi-add-unit"
                      aria-label={`Unit ${item.name}`}
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u} value={u}>{t(`unit.${u}`)}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onRemove(index)}
                      className="btn btn-secondary multi-add-remove"
                      aria-label={t('item.remove_item', { itemName: item.name })}
                    >
                      ✕
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>

          <p className="multi-add-summary">
            {t('item.add_multiple_confirm', { count: addableCount })}
          </p>

          <div className="multi-add-actions">
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleConfirm}
              disabled={addableCount === 0}
            >
              {t('item.add')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MultiAddConfirmModal;

// Local clamp so the modal never stores an out-of-range quantity.
function clampQty(value: string): number {
  const parsed = parseFloat(value.replace(',', '.'));
  if (isNaN(parsed) || parsed < 0.1) return 0.1;
  if (parsed > 9999) return 9999;
  return parsed;
}
