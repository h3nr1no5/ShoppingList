import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import Swipeable from './Swipeable';

const touchAt = (x: number, y: number) => ({
  touches: [{ clientX: x, clientY: y }],
  targetTouches: [{ clientX: x, clientY: y }],
});

const touchEndEvent = { touches: [], targetTouches: [] };

function renderSwipeable() {
  const onSwipe = vi.fn();
  const onSwipeRight = vi.fn();
  const utils = render(
    <Swipeable onSwipe={onSwipe} onSwipeRight={onSwipeRight}>
      <div data-testid="swipe-content">Item</div>
    </Swipeable>
  );
  const content = utils.container.querySelector('.swipeable-content') as HTMLElement;
  const wrapper = utils.container.querySelector('.swipeable-wrapper') as HTMLElement;
  return { onSwipe, onSwipeRight, content, wrapper };
}

describe('Swipeable axis lock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('vertical-dominant move with horizontal drift does NOT translate or trigger swipe', () => {
    const { onSwipe, onSwipeRight, content } = renderSwipeable();

    // dy=200, dx=90 → vertical dominant, horizontal drift is past the swipe threshold
    fireEvent.touchStart(content, touchAt(100, 50));
    fireEvent.touchMove(content, touchAt(10, 250));
    fireEvent.touchEnd(content, touchEndEvent);

    expect(content.style.transform).toBe('');
    expect(onSwipe).not.toHaveBeenCalled();
    expect(onSwipeRight).not.toHaveBeenCalled();
  });

  test('movement inside the slop window does nothing', () => {
    const { onSwipe, onSwipeRight, content } = renderSwipeable();

    // dx=5, dy=5 — inside the 10px decision window
    fireEvent.touchStart(content, touchAt(100, 100));
    fireEvent.touchMove(content, touchAt(105, 105));
    fireEvent.touchEnd(content, touchEndEvent);

    expect(content.style.transform).toBe('');
    expect(onSwipe).not.toHaveBeenCalled();
    expect(onSwipeRight).not.toHaveBeenCalled();
  });

  test('left swipe triggers onSwipe (delete) and translates content', () => {
    const { onSwipe, onSwipeRight, content } = renderSwipeable();

    // horizontal dominant: dx=90, dy=0 → left swipe
    fireEvent.touchStart(content, touchAt(100, 200));
    fireEvent.touchMove(content, touchAt(10, 200));
    expect(content.style.transform).toBe('translateX(-90px)');

    fireEvent.touchEnd(content, touchEndEvent);

    expect(onSwipe).toHaveBeenCalledTimes(1);
    expect(onSwipeRight).not.toHaveBeenCalled();
    expect(content.style.transform).toBe('translateX(-100px)');
  });

  test('right swipe triggers onSwipeRight (edit)', () => {
    const { onSwipe, onSwipeRight, content } = renderSwipeable();

    // horizontal dominant: dx=150, dy=20 → right swipe, clamped to 100px
    fireEvent.touchStart(content, touchAt(50, 200));
    fireEvent.touchMove(content, touchAt(200, 180));
    expect(content.style.transform).toBe('translateX(100px)');

    fireEvent.touchEnd(content, touchEndEvent);

    expect(onSwipeRight).toHaveBeenCalledTimes(1);
    expect(onSwipe).not.toHaveBeenCalled();
    expect(content.style.transform).toBe('translateX(100px)');
  });

  test('tap on an open item does NOT re-trigger the swipe action', () => {
    const { onSwipe, content, wrapper } = renderSwipeable();

    // Open the item with a left swipe
    fireEvent.touchStart(content, touchAt(100, 200));
    fireEvent.touchMove(content, touchAt(10, 200));
    fireEvent.touchEnd(content, touchEndEvent);
    expect(onSwipe).toHaveBeenCalledTimes(1);
    expect(wrapper.classList.contains('swiping-active')).toBe(true);

    // Simple tap on the already-open item (no movement)
    fireEvent.touchStart(content, touchAt(50, 100));
    fireEvent.touchEnd(content, touchEndEvent);

    // Must not fire onSwipe again; the tap just closes the open swipe
    expect(onSwipe).toHaveBeenCalledTimes(1);
    expect(content.style.transform).toBe('');
    expect(wrapper.classList.contains('swiping-active')).toBe(false);
  });

  test('vertical scroll over an open item resets it cleanly (no stuck translation)', () => {
    const { onSwipe, onSwipeRight, content, wrapper } = renderSwipeable();

    // Open the item with a left swipe
    fireEvent.touchStart(content, touchAt(100, 200));
    fireEvent.touchMove(content, touchAt(10, 200));
    fireEvent.touchEnd(content, touchEndEvent);
    expect(onSwipe).toHaveBeenCalledTimes(1);

    // Vertical scroll starting on the open item
    fireEvent.touchStart(content, touchAt(100, 100));
    fireEvent.touchMove(content, touchAt(105, 300));
    fireEvent.touchEnd(content, touchEndEvent);

    // Item must be back in its resting state — no leftover translateX
    expect(content.style.transform).toBe('');
    expect(wrapper.classList.contains('swiping-active')).toBe(false);
    expect(onSwipe).toHaveBeenCalledTimes(1);
    expect(onSwipeRight).not.toHaveBeenCalled();
  });
});
