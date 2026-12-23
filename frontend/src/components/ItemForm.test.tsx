import { render, screen, fireEvent, within } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import ItemForm from './ItemForm';

// Initialize i18n so useTranslation works (ItemForm doesn't import i18n directly)
import '../i18n/i18n';

describe('ItemForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Basic rendering', () => {
    it('renders a name field, a submit button, and a unit dropdown', () => {
      render(<ItemForm onSubmit={vi.fn()} />);

      expect(screen.getByLabelText('Item name')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /add/i })).toBeInTheDocument();
      expect(screen.getByLabelText('Unit')).toBeInTheDocument();
    });

    it('the unit dropdown has default value "pcs"', () => {
      render(<ItemForm onSubmit={vi.fn()} />);

      const unitSelect = screen.getByLabelText('Unit') as HTMLSelectElement;
      expect(unitSelect.value).toBe('pcs');
    });
  });

  describe('Submit flow', () => {
    it('submitting with name="Apples", quantity=2, unit="kg" calls onSubmit("Apples", 2, "kg")', () => {
      const onSubmit = vi.fn();
      render(<ItemForm onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText('Item name'), {
        target: { value: 'Apples' },
      });
      fireEvent.change(screen.getByLabelText('Quantity'), {
        target: { value: '2' },
      });
      fireEvent.change(screen.getByLabelText('Unit'), {
        target: { value: 'kg' },
      });

      fireEvent.click(screen.getByRole('button', { name: /add/i }));

      expect(onSubmit).toHaveBeenCalledWith('Apples', 2, 'kg', false);
    });

    it('unit resets to "pcs" after a successful submit', () => {
      render(<ItemForm onSubmit={vi.fn()} />);

      const unitSelect = screen.getByLabelText('Unit') as HTMLSelectElement;

      // Change unit to "kg"
      fireEvent.change(unitSelect, { target: { value: 'kg' } });
      expect(unitSelect.value).toBe('kg');

      // Fill in name and submit
      fireEvent.change(screen.getByLabelText('Item name'), {
        target: { value: 'Test' },
      });
      fireEvent.click(screen.getByRole('button', { name: /add/i }));

      // Unit should be reset to "pcs"
      expect(unitSelect.value).toBe('pcs');
    });

    it('quantity is clamped to the 0.1 minimum (entering 0 or negative clamps to 0.1)', () => {
      const onSubmit = vi.fn();
      render(<ItemForm onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText('Item name'), {
        target: { value: 'Test' },
      });
      fireEvent.change(screen.getByLabelText('Quantity'), {
        target: { value: '0' },
      });

      fireEvent.click(screen.getByRole('button', { name: /add/i }));

      expect(onSubmit).toHaveBeenCalledWith('Test', 0.1, 'pcs', false);
    });

    it('spoon units survive the POST clamp end-to-end ("3 pl kukurice" → 45 ml)', () => {
      const onSubmit = vi.fn();
      render(<ItemForm onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText('Item name'), {
        target: { value: '3 pl kukurice' },
      });

      fireEvent.click(screen.getByRole('button', { name: /add/i }));

      expect(onSubmit).toHaveBeenCalledWith('kukurice', 45, 'ml', false);
    });

    it('teaspoons survive the POST clamp end-to-end ("2 čl só" → 10 ml)', () => {
      const onSubmit = vi.fn();
      render(<ItemForm onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText('Item name'), {
        target: { value: '2 čl só' },
      });

      fireEvent.click(screen.getByRole('button', { name: /add/i }));

      expect(onSubmit).toHaveBeenCalledWith('só', 10, 'ml', false);
    });
  });

  describe('Validation', () => {
    it('submitting with empty name does NOT call onSubmit', () => {
      const onSubmit = vi.fn();
      render(<ItemForm onSubmit={onSubmit} />);

      // Click submit without entering a name
      fireEvent.click(screen.getByRole('button', { name: /add/i }));

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('if quantity is empty, defaults to 1', () => {
      const onSubmit = vi.fn();
      render(<ItemForm onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText('Item name'), {
        target: { value: 'Test' },
      });

      // Clear the quantity to empty
      const quantityInput = screen.getByLabelText('Quantity');
      fireEvent.change(quantityInput, { target: { value: '' } });

      fireEvent.click(screen.getByRole('button', { name: /add/i }));

      expect(onSubmit).toHaveBeenCalledWith('Test', 1, 'pcs', false);
    });
  });

  describe('Comma as decimal separator', () => {
    it('accepts comma as decimal separator in quantity', () => {
      const onSubmit = vi.fn();
      render(<ItemForm onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText('Item name'), {
        target: { value: 'Test' },
      });
      fireEvent.change(screen.getByLabelText('Quantity'), {
        target: { value: '2,5' },
      });

      fireEvent.click(screen.getByRole('button', { name: /add/i }));
      expect(onSubmit).toHaveBeenCalledWith('Test', 2.5, 'pcs', false);
    });

    it('blur normalizes comma to period display', () => {
      render(<ItemForm onSubmit={vi.fn()} />);

      const quantityInput = screen.getByLabelText('Quantity');
      fireEvent.change(quantityInput, { target: { value: '3,5' } });
      fireEvent.blur(quantityInput);

      expect(quantityInput).toHaveValue('3.5');
    });
  });
});

describe('Multi-item detection', () => {
  const onSubmit = vi.fn();
  const onSubmitMultiple = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    onSubmit.mockClear();
    onSubmitMultiple.mockClear();
  });

  it('typing comma-separated text and submitting opens the confirmation modal', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    fireEvent.change(screen.getByLabelText('Item name'), {
      target: { value: 'Apples, Bananas' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Add Multiple Items')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onSubmitMultiple).not.toHaveBeenCalled();
  });

  it('a single item submission does NOT open the confirmation modal', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    fireEvent.change(screen.getByLabelText('Item name'), {
      target: { value: 'Apples' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith('Apples', 1, 'pcs', false);
    expect(onSubmitMultiple).not.toHaveBeenCalled();
  });

  it('pasting multiline text opens the confirmation and does not fill the input', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const input = screen.getByLabelText('Item name');
    fireEvent.paste(input, {
      clipboardData: { getData: () => 'Apples\nBananas\nMilk' },
    });

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(screen.getByText('Detected 3 items:')).toBeInTheDocument();
  });

  it('single item with quantity and unit submits extracted values', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, { target: { value: 'flour 2 kg' } });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith('flour', 2, 'kg', false);
    expect(onSubmitMultiple).not.toHaveBeenCalled();
  });

  it('single item with converted unit submits converted values (dkg → g)', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, { target: { value: 'butter 5 dkg' } });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(onSubmit).toHaveBeenCalledWith('butter', 50, 'g', false);
  });

  it('multiline paste keeps per-item quantities and units in the modal', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, {
      target: { value: 'milk 2 kg\neggs\n50 dkg butter' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    const modal = screen.getByRole('alertdialog');
    expect(within(modal).getByLabelText(/Quantity milk/)).toHaveValue('2');
    expect(within(modal).getByLabelText(/Quantity eggs/)).toHaveValue('1');
    expect(within(modal).getByLabelText(/Quantity butter/)).toHaveValue('500');

    const addButton = within(modal).getByRole('button', { name: /add/i });
    fireEvent.click(addButton);

    expect(onSubmitMultiple).toHaveBeenCalledWith([
      { name: 'milk', quantity: 2, unit: 'kg', isChecked: false },
      { name: 'eggs', quantity: 1, unit: 'pcs', isChecked: false },
      { name: 'butter', quantity: 500, unit: 'g', isChecked: false },
    ]);
  });

  it('items without parsed quantity fall back to the form values in the modal', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'kg' } });

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, { target: { value: 'milk 2 kg\nbread' } });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    const modal = screen.getByRole('alertdialog');
    expect(within(modal).getByLabelText(/Quantity milk/)).toHaveValue('2');
    expect(within(modal).getByLabelText(/Quantity bread/)).toHaveValue('3');

    fireEvent.click(within(modal).getByRole('button', { name: /add/i }));
    expect(onSubmitMultiple).toHaveBeenCalledWith([
      { name: 'milk', quantity: 2, unit: 'kg', isChecked: false },
      { name: 'bread', quantity: 3, unit: 'kg', isChecked: false },
    ]);
  });

  it('multiline text landing without a paste event opens the confirmation on submit (mobile regression)', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    // Simulates mobile paste where the paste event never fires (iOS keyboard
    // paste button / Android IME): the text arrives via a change event only.
    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, { target: { value: 'Apples\nBananas\nMilk' } });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Detected 3 items:')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onSubmitMultiple).not.toHaveBeenCalled();
  });

  it('pressing Enter submits the name field', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, { target: { value: 'Apples' } });
    fireEvent.keyDown(nameField, { key: 'Enter' });

    expect(onSubmit).toHaveBeenCalledWith('Apples', 1, 'pcs', false);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('single [x] item submits as checked', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, { target: { value: '[x] milk' } });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith('milk', 1, 'pcs', true);
  });

  it('single [] item submits as unchecked and strips the marker', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, { target: { value: '[] bread' } });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(onSubmit).toHaveBeenCalledWith('bread', 1, 'pcs', false);
  });

  it('multiline paste with [x] keeps checked state through the modal', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    const nameField = screen.getByLabelText('Item name');
    fireEvent.change(nameField, {
      target: { value: '[x] 45 dkg keksz\nmilk\n[] eggs' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    const modal = screen.getByRole('alertdialog');
    // Checked rows show a ✓ indicator
    expect(within(modal).getAllByText('✓')).toHaveLength(1);

    fireEvent.click(within(modal).getByRole('button', { name: /add/i }));
    expect(onSubmitMultiple).toHaveBeenCalledWith([
      { name: 'keksz', quantity: 450, unit: 'g', isChecked: true },
      { name: 'milk', quantity: 1, unit: 'pcs', isChecked: false },
      { name: 'eggs', quantity: 1, unit: 'pcs', isChecked: false },
    ]);
  });

  it('confirm adds multiple items using current quantity and unit', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    fireEvent.change(screen.getByLabelText('Item name'), {
      target: { value: 'Apples, Bananas' },
    });
    fireEvent.change(screen.getByLabelText('Quantity'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Unit'), {
      target: { value: 'kg' },
    });

    // Open the modal
    fireEvent.click(screen.getByRole('button', { name: /add/i }));
    const modal = screen.getByRole('alertdialog');

    // Adjust quantity of the first row
    const qtyInput = within(modal).getByLabelText(/Quantity Apples/);
    fireEvent.change(qtyInput, { target: { value: '3' } });

    // Confirm
    const addButton = within(modal).getByRole('button', { name: /add/i });
    fireEvent.click(addButton);

    expect(onSubmitMultiple).toHaveBeenCalledWith([
      { name: 'Apples', quantity: 3, unit: 'kg', isChecked: false },
      { name: 'Bananas', quantity: 2, unit: 'kg', isChecked: false },
    ]);
    // Input cleared after confirm
    expect(screen.getByLabelText('Item name')).toHaveValue('');
  });

  it('removing an item excludes it from the confirmation', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    fireEvent.change(screen.getByLabelText('Item name'), {
      target: { value: 'Apples, Bananas' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    const modal = screen.getByRole('alertdialog');
    const removeButtons = within(modal).getAllByRole('button', {
      name: /remove apples/i,
    });
    fireEvent.click(removeButtons[0]);

    const addButton = within(modal).getByRole('button', { name: /add/i });
    fireEvent.click(addButton);

    expect(onSubmitMultiple).toHaveBeenCalledWith([
      { name: 'Bananas', quantity: 1, unit: 'pcs', isChecked: false },
    ]);
  });

  it('cancelling keeps the typed text and does not submit', () => {
    render(<ItemForm onSubmit={onSubmit} onSubmitMultiple={onSubmitMultiple} />);

    fireEvent.change(screen.getByLabelText('Item name'), {
      target: { value: 'Apples, Bananas' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    const modal = screen.getByRole('alertdialog');
    fireEvent.click(within(modal).getByRole('button', { name: /cancel/i }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Item name')).toHaveValue('Apples, Bananas');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onSubmitMultiple).not.toHaveBeenCalled();
  });

  it('without onSubmitMultiple, comma text submits as a single item', () => {
    render(<ItemForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Item name'), {
      target: { value: 'Apples, Bananas' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith('Apples, Bananas', 1, 'pcs');
  });

  it('without onSubmitMultiple, pasted newlines are collapsed in the single-item name', () => {
    render(<ItemForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Item name'), {
      target: { value: 'milk\neggs' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add/i }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith('milk eggs', 1, 'pcs');
  });
});
