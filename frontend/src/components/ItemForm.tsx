import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { UNIT_OPTIONS } from '../constants';
import { clampQuantity } from '../utils/quantity';
import { parseItemNames } from '../utils/parseItems';
import MultiAddConfirmModal from './MultiAddConfirmModal';

export interface DetectedItem {
  name: string;
  quantity: number;
  unit: string;
  isDuplicate: boolean;
}

interface ItemFormProps {
  onSubmit: (name: string, quantity: number, unit: string) => void;
  onSubmitMultiple?: (items: Array<{ name: string; quantity: number; unit: string }>) => void;
  onCancel?: () => void;
  /** Lowercase names already present in the list, used to mark duplicates in the multi-add popup. */
  existingItemNames?: string[];
}

const ItemForm: React.FC<ItemFormProps> = ({
  onSubmit,
  onSubmitMultiple,
  onCancel,
  existingItemNames = [],
}) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [quantityInput, setQuantityInput] = useState("1");
  const [unit, setUnit] = useState("pcs");
  const [showMultiConfirm, setShowMultiConfirm] = useState(false);
  const [multiItems, setMultiItems] = useState<DetectedItem[]>([]);
  const nameRef = useRef<HTMLTextAreaElement>(null);

  // Auto-grow the textarea so pasted multi-line content stays visible.
  useEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [name]);

  const existingNamesLower = useMemo(
    () => new Set(existingItemNames.map(n => n.trim().toLowerCase())),
    [existingItemNames],
  );

  /**
   * Build the detected-item list from parsed names, marking duplicates against
   * the existing list and within the batch itself.
   */
  const buildMultiItems = useCallback(
    (detected: string[]): DetectedItem[] => {
      const seenWithinBatch = new Set<string>();
      return detected.map((n) => {
        const key = n.toLowerCase();
        const alreadyInList = existingNamesLower.has(key);
        const alreadyInBatch = seenWithinBatch.has(key);
        seenWithinBatch.add(key);
        return {
          name: n,
          quantity: clampQuantity(quantityInput),
          unit,
          isDuplicate: alreadyInList || alreadyInBatch,
        };
      });
    },
    [existingNamesLower, quantityInput, unit],
  );

  const openMultiConfirm = (detected: string[]): void => {
    setMultiItems(buildMultiItems(detected));
    setShowMultiConfirm(true);
  };

  const handlePaste = (e: React.ClipboardEvent): void => {
    if (!onSubmitMultiple) return;
    const clipboardText = e.clipboardData.getData('text');
    const detected = parseItemNames(clipboardText);
    if (detected.length > 1) {
      e.preventDefault();
      openMultiConfirm(detected);
    }
    // <= 1 item: allow default paste (single-item path handles it on submit).
  };

  const submitForm = (): void => {
    const detected = parseItemNames(name);
    if (detected.length > 1 && onSubmitMultiple) {
      openMultiConfirm(detected);
      return;
    }
    if (name.trim()) {
      const finalQty = clampQuantity(quantityInput);
      onSubmit(name.trim(), finalQty, unit);
      setName('');
      setQuantityInput("1");
      setUnit("pcs");
    }
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    submitForm();
  };

  // Enter submits (desktop parity); Shift+Enter inserts a newline.
  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitForm();
    }
  };

  const handleMultiQuantityChange = (index: number, value: string | number): void => {
    setMultiItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, quantity: clampQuantity(String(value)) } : item,
      ),
    );
  };

  const handleMultiUnitChange = (index: number, unitValue: string): void => {
    setMultiItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, unit: unitValue } : item)),
    );
  };

  const handleMultiRemove = (index: number): void => {
    setMultiItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMultiConfirm = (): void => {
    const toAdd = multiItems.filter((item) => !item.isDuplicate);
    if (toAdd.length === 0) {
      // Nothing to add (all duplicates) — clear input and close.
      setShowMultiConfirm(false);
      setMultiItems([]);
      setName('');
      setQuantityInput("1");
      setUnit("pcs");
      return;
    }
    if (onSubmitMultiple) {
      onSubmitMultiple(
        toAdd.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
      );
    }
    setShowMultiConfirm(false);
    setMultiItems([]);
    setName('');
    setQuantityInput("1");
    setUnit("pcs");
  };

  const handleMultiCancel = (): void => {
    setShowMultiConfirm(false);
    setMultiItems([]);
    // Keep the typed text so the user can edit or re-paste.
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="item-form">
        <div className="item-form-row">
          {/* Textarea instead of input: single-line `<input>` strips \n from
              pasted text (HTML value sanitization), and mobile browsers often
              skip the paste event entirely — so multiline paste used to become
              concatenated words. A textarea preserves newlines, letting
              on-submit detection open the multi-add modal. */}
          <textarea
            ref={nameRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={handleNameKeyDown}
            rows={1}
            className="form-input item-name-input"
            placeholder={t('item.add_new_item')}
            autoFocus
          />
          <input
            type="text"
            inputMode="numeric"
            min="1"
            max="9999"
            value={quantityInput}
            onChange={(e) => setQuantityInput(e.target.value)}
            onBlur={() => {
              const clamped = clampQuantity(quantityInput);
              setQuantityInput(String(clamped));
            }}
            className="form-input quantity-input"
            aria-label={t('item.quantity_aria')}
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="form-input unit-select"
            aria-label="Unit"
          >
            {UNIT_OPTIONS.map((u) => (
              <option key={u} value={u}>{t(`unit.${u}`)}</option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary">
            {t('item.add')}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="btn btn-secondary"
            >
              {t('common.cancel')}
            </button>
          )}
        </div>
      </form>

      <MultiAddConfirmModal
        isOpen={showMultiConfirm}
        items={multiItems}
        onQuantityChange={handleMultiQuantityChange}
        onUnitChange={handleMultiUnitChange}
        onRemove={handleMultiRemove}
        onConfirm={handleMultiConfirm}
        onCancel={handleMultiCancel}
      />
    </>
  );
};

export default ItemForm;
