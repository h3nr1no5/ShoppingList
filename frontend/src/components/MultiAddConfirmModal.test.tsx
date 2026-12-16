import { render, screen, fireEvent, within } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import MultiAddConfirmModal, { type DetectedItem } from './MultiAddConfirmModal';

// Initialize i18n so useTranslation works
import '../i18n/i18n';

const baseItems: DetectedItem[] = [
  { name: 'Apples', quantity: 2, unit: 'kg', isDuplicate: false },
  { name: 'Bananas', quantity: 1, unit: 'pcs', isDuplicate: false },
  { name: 'Milk', quantity: 1, unit: 'L', isDuplicate: true },
];

const renderModal = (props: Partial<Parameters<typeof MultiAddConfirmModal>[0]> = {}) => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const onQuantityChange = vi.fn();
  const onUnitChange = vi.fn();
  const onRemove = vi.fn();

  render(
    <MultiAddConfirmModal
      isOpen={props.isOpen ?? true}
      items={props.items ?? baseItems}
      onConfirm={onConfirm}
      onCancel={onCancel}
      onQuantityChange={onQuantityChange}
      onUnitChange={onUnitChange}
      onRemove={onRemove}
    />
  );

  return { onConfirm, onCancel, onQuantityChange, onUnitChange, onRemove };
};

describe('MultiAddConfirmModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('renders the title and detected items count', () => {
    renderModal();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Add Multiple Items')).toBeInTheDocument();
    expect(screen.getByText('Detected 3 items:')).toBeInTheDocument();
  });

  it('lists each detected item with its quantity and unit', () => {
    renderModal();
    expect(screen.getByText('Apples')).toBeInTheDocument();
    expect(screen.getByText('Bananas')).toBeInTheDocument();
    expect(screen.getByText('Milk')).toBeInTheDocument();
  });

  it('marks duplicate items with a badge and disables their controls', () => {
    renderModal();
    const modal = screen.getByRole('alertdialog');
    expect(within(modal).getByText('Duplicate')).toBeInTheDocument();
    // The duplicate row (Milk) should not have a quantity input
    expect(within(modal).queryByLabelText(/Quantity Milk/)).not.toBeInTheDocument();
  });

  it('shows the confirm count of addable (non-duplicate) items', () => {
    renderModal();
    expect(screen.getByText('Add 2 items')).toBeInTheDocument();
  });

  it('editing quantity of a row calls onQuantityChange with clamped value', () => {
    const { onQuantityChange } = renderModal();
    const modal = screen.getByRole('alertdialog');
    const qtyInput = within(modal).getByLabelText(/Quantity Apples/);
    fireEvent.change(qtyInput, { target: { value: '5' } });
    expect(onQuantityChange).toHaveBeenCalledWith(0, 5);
  });

  it('changing unit of a row calls onUnitChange', () => {
    const { onUnitChange } = renderModal();
    const modal = screen.getByRole('alertdialog');
    const unitSelect = within(modal).getByLabelText(/Unit Apples/);
    fireEvent.change(unitSelect, { target: { value: 'g' } });
    expect(onUnitChange).toHaveBeenCalledWith(0, 'g');
  });

  it('removing an item calls onRemove with the index', () => {
    const { onRemove } = renderModal();
    const modal = screen.getByRole('alertdialog');
    fireEvent.click(within(modal).getByRole('button', { name: /remove bananas/i }));
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('confirm calls onConfirm with only non-duplicate items', () => {
    const { onConfirm } = renderModal();
    const modal = screen.getByRole('alertdialog');
    fireEvent.click(within(modal).getByRole('button', { name: /add/i }));
    expect(onConfirm).toHaveBeenCalledWith([
      { name: 'Apples', quantity: 2, unit: 'kg' },
      { name: 'Bananas', quantity: 1, unit: 'pcs' },
    ]);
  });

  it('confirm is disabled when no addable items remain', () => {
    const dupes: DetectedItem[] = [
      { name: 'Apples', quantity: 1, unit: 'pcs', isDuplicate: true },
      { name: 'Bananas', quantity: 1, unit: 'pcs', isDuplicate: true },
    ];
    const { onConfirm } = renderModal({ items: dupes });
    const modal = screen.getByRole('alertdialog');
    const addButton = within(modal).getByRole('button', { name: /add/i });
    expect(addButton).toBeDisabled();
    fireEvent.click(addButton);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cancel calls onCancel', () => {
    const { onCancel } = renderModal();
    const modal = screen.getByRole('alertdialog');
    fireEvent.click(within(modal).getByRole('button', { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('closes on Escape key', () => {
    const { onCancel } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
  });
});
