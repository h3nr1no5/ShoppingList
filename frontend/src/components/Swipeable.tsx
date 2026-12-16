import React, { useRef, useState, useCallback, useEffect } from 'react';

interface SwipeableProps {
  children: React.ReactNode;
  onSwipe: () => void;
  onSwipeRight?: () => void;
  className?: string;
}

// Horizontal distance required to commit a swipe action
const SWIPE_THRESHOLD = 80;
// Decision window before the gesture axis is committed (iOS ~10pt / Android ~8dp conventions)
const AXIS_SLOP = 10;

const Swipeable: React.FC<SwipeableProps> = ({ children, onSwipe, onSwipeRight, className = '' }) => {
  const startX = useRef(0);
  const startY = useRef(0);
  const isDragging = useRef(false);
  const translateXRef = useRef(0);
  const hasUnmountedRef = useRef(false);
  // 'x' = horizontal swipe, 'y' = vertical scroll, null = not decided yet (decided once per gesture)
  const axisLock = useRef<'x' | 'y' | null>(null);
  const [translateX, setTranslateX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [isSwiped, setIsSwiped] = useState(false);

  // Track unmount to prevent state updates after component is unmounted
  useEffect(() => {
    hasUnmountedRef.current = false;
    return () => {
      hasUnmountedRef.current = true;
    };
  }, []);

  const resetSwipe = useCallback(() => {
    setTranslateX(0);
    translateXRef.current = 0;
    setIsSwiping(false);
    setIsSwiped(false);
    axisLock.current = null;
  }, []);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      startX.current = e.touches[0].clientX;
      startY.current = e.touches[0].clientY;
      axisLock.current = null; // fresh decision each gesture
      isDragging.current = true;
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging.current) return;

    const deltaX = Math.abs(e.touches[0].clientX - startX.current);
    const deltaY = Math.abs(e.touches[0].clientY - startY.current);

    // Commit the axis once per gesture; ignore drift inside the slop window
    if (axisLock.current === null) {
      if (deltaY > AXIS_SLOP && deltaY > deltaX) axisLock.current = 'y';
      else if (deltaX > AXIS_SLOP && deltaX > deltaY) axisLock.current = 'x';
      else return;
    }

    // Vertical scroll: ignore ALL horizontal drift
    if (axisLock.current === 'y') return;

    // Horizontal swipe: existing behavior, clamped to 100px
    const diff = startX.current - e.touches[0].clientX;
    const clampedDiff = Math.min(Math.abs(diff), 100);
    if (diff > 0) {
      // Left swipe (negative translateX)
      setTranslateX(-clampedDiff);
      translateXRef.current = -clampedDiff;
      setIsSwiping(true);
    } else if (diff < 0) {
      // Right swipe (positive translateX)
      setTranslateX(clampedDiff);
      translateXRef.current = clampedDiff;
      setIsSwiping(true);
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;

    // A tap (no movement beyond the slop) or a vertical scroll must never
    // trigger a swipe action — just reset (also closes an already-open swipe)
    if (axisLock.current === null || axisLock.current === 'y') {
      resetSwipe();
      return;
    }

    const currentTranslateX = translateXRef.current;

    if (currentTranslateX < -SWIPE_THRESHOLD) {
      // Swiped left beyond threshold - delete
      setTranslateX(-100);
      translateXRef.current = -100;
      setIsSwiped(true);
      setIsSwiping(false);
      onSwipe();
    } else if (currentTranslateX > SWIPE_THRESHOLD) {
      // Swiped right beyond threshold - edit
      setTranslateX(100);
      translateXRef.current = 100;
      setIsSwiped(true);
      setIsSwiping(false);
      onSwipeRight?.();
    } else {
      resetSwipe();
    }
  }, [resetSwipe, onSwipe, onSwipeRight]);

  // Close swipe when tapping elsewhere
  useEffect(() => {
    if (!isSwiped) return;

    const handleClickOutside = () => {
      if (!hasUnmountedRef.current) {
        resetSwipe();
      }
    };

    // Small delay to prevent immediate closing from the touchend
    const timer = setTimeout(() => {
      if (!hasUnmountedRef.current) {
        document.addEventListener('touchstart', handleClickOutside, { once: true });
        document.addEventListener('click', handleClickOutside, { once: true });
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      // Also remove any listeners that may have been added
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('click', handleClickOutside);
    };
  }, [isSwiped, resetSwipe]);

  return (
    <div className={`swipeable-wrapper ${className}${(isSwiping || isSwiped) ? ' swiping-active' : ''}`}>
      <div className="swipeable-edit-bg" aria-hidden="true">✏️</div>
      <div className="swipeable-delete-bg" aria-hidden="true">🗑️</div>
      <div
        className={`swipeable-content ${isSwiping ? 'swiping' : ''}`}
        style={{ transform: translateX !== 0 ? `translateX(${translateX}px)` : undefined }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
};

export default Swipeable;
