import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { UNIT_OPTIONS } from '../constants';
import { clampQuantity } from '../utils/quantity';
import { parseItemEntries, type ParsedItemEntry } from '../utils/parseItems';
import MultiAddConfirmModal from './MultiAddConfirmModal';

export interface DetectedItem {
  name: string;
  quantity: number;
  unit: string;
  isDuplicate: boolean;
  isChecked: boolean;
}

export interface SubmitMultipleItem {
  name: string;
  quantity: number;
  unit: string;
  isChecked?: boolean;
}

interface ItemFormProps {
  onSubmit: (name: string, quantity: number, unit: string, isChecked?: boolean) => void;
  onSubmitMultiple?: (items: SubmitMultipleItem[]) => void;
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
   * Build the detected-item list from parsed entries. Each entry keeps its own
   * parsed quantity/unit ("2 kg flour", "50 dkg butter" → 500 g); entries
   * without one fall back to the form's current quantity/unit.
   */
  const buildMultiItems = useCallback(
    (entries: ParsedItemEntry[]): DetectedItem[] => {
      const seenWithinBatch = new Set<string>();
      return entries.map((entry) => {
        const key = entry.name.toLowerCase();
        const alreadyInList = existingNamesLower.has(key);
        const alreadyInBatch = seenWithinBatch.has(key);
        seenWithinBatch.add(key);
        return {
          name: entry.name,
          quantity: clampQuantity(String(entry.quantity ?? quantityInput)),
          unit: entry.unit ?? unit,
          isDuplicate: alreadyInList || alreadyInBatch,
          isChecked: entry.isChecked,
        };
      });
    },
    [existingNamesLower, quantityInput, unit],
  );

  const openMultiConfirm = (entries: ParsedItemEntry[]): void => {
    setMultiItems(buildMultiItems(entries));
    setShowMultiConfirm(true);
  };

  const handlePaste = (e: React.ClipboardEvent): void => {
    if (!onSubmitMultiple) return;
    const clipboardText = e.clipboardData.getData('text');
    const entries = parseItemEntries(clipboardText);
    if (entries.length > 1) {
      e.preventDefault();
      openMultiConfirm(entries);
    }
    // <= 1 item: allow default paste (single-item path handles it on submit).
  };

  const submitForm = (): void => {
    const entries = parseItemEntries(name);
    if (entries.length > 1) {
      if (onSubmitMultiple) {
        openMultiConfirm(entries);
      } else {
        // Keep legacy behavior: without bulk-add support the raw text
        // submits as a single item. Collapse whitespace so pasted newlines
        // don't become embedded in the item name.
        if (name.trim()) {
          onSubmit(name.trim().replace(/\s+/g, ' '), clampQuantity(quantityInput), unit);
          setName('');
          setQuantityInput("1");
          setUnit("pcs");
        }
      }
      return;
    }
    if (entries.length === 1) {
      const entry = entries[0];
      if (entry.name) {
        // Single item: use its parsed quantity/unit, falling back to the
        // form's current values when the text had none ("milk" → 1 pcs).
        onSubmit(
          entry.name,
          clampQuantity(String(entry.quantity ?? quantityInput)),
          entry.unit ?? unit,
          entry.isChecked,
        );
        setName('');
        setQuantityInput("1");
        setUnit("pcs");
      }
      // entry.name empty (e.g. text was just "2 kg"): nothing to name — ignore.
      return;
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
        toAdd.map(({ name, quantity, unit, isChecked }) => ({ name, quantity, unit, isChecked })),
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
            aria-label={t('item.item_name_aria')}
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
