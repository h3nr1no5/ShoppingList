import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

type LanguageCode = 'en' | 'hu' | 'sk';

const LANGUAGES: ReadonlyArray<{ code: LanguageCode; label: string; short: string }> = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hu', label: 'Magyar', short: 'HU' },
  { code: 'sk', label: 'Slovenčina', short: 'SK' },
];

const getCurrentLanguage = (language?: string) => {
  const tag = (language ?? 'en').toLowerCase();
  if (tag.startsWith('hu')) return LANGUAGES[1];
  if (tag.startsWith('sk')) return LANGUAGES[2];
  return LANGUAGES[0];
};

const LanguageToggle: React.FC = () => {
  const { i18n } = useTranslation();
  const currentLanguage = getCurrentLanguage(i18n.resolvedLanguage || i18n.language);

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const focusIndexOnOpenRef = useRef<number | null>(null);
  const menuId = useId();

  const currentIndex = LANGUAGES.findIndex((lang) => lang.code === currentLanguage.code);
  const menuLabel = `Language: ${currentLanguage.label}`;

  useEffect(() => {
    if (!isOpen) return;
    const index = focusIndexOnOpenRef.current ?? currentIndex;
    focusIndexOnOpenRef.current = null;
    itemRefs.current[index]?.focus({ preventScroll: true });
  }, [isOpen, currentIndex]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  const openMenu = (focusIndex?: number): void => {
    focusIndexOnOpenRef.current = focusIndex ?? currentIndex;
    setIsOpen(true);
  };

  const closeMenu = (restoreFocus = false): void => {
    setIsOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  };

  const handleSelect = (code: LanguageCode): void => {
    setIsOpen(false);
    if (code !== currentLanguage.code) {
      void i18n.changeLanguage(code);
    }
    triggerRef.current?.focus({ preventScroll: true });
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (isOpen) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu(currentIndex);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu(currentIndex);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
      return;
    }

    if (!isOpen) return;

    if (event.key === 'Tab') {
      setIsOpen(false);
      return;
    }

    const activeIndex = itemRefs.current.findIndex((el) => el === document.activeElement);
    const baseIndex = activeIndex >= 0 ? activeIndex : currentIndex;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        itemRefs.current[(baseIndex + 1) % LANGUAGES.length]?.focus({ preventScroll: true });
        break;
      case 'ArrowUp':
        event.preventDefault();
        itemRefs.current[(baseIndex - 1 + LANGUAGES.length) % LANGUAGES.length]?.focus({
          preventScroll: true,
        });
        break;
      case 'Home':
        event.preventDefault();
        itemRefs.current[0]?.focus({ preventScroll: true });
        break;
      case 'End':
        event.preventDefault();
        itemRefs.current[LANGUAGES.length - 1]?.focus({ preventScroll: true });
        break;
      default:
        break;
    }
  };

  return (
    <div
      ref={containerRef}
      className="lang-selector"
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (isOpen && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-icon lang-toggle"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-label={menuLabel}
        title={menuLabel}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        {currentLanguage.short}
      </button>

      {isOpen && (
        <div id={menuId} role="menu" aria-label={menuLabel} className="lang-selector-menu">
          {LANGUAGES.map((lang, index) => {
            const isActive = lang.code === currentLanguage.code;
            return (
              <button
                key={lang.code}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                tabIndex={index === currentIndex ? 0 : -1}
                className={`lang-selector-item${isActive ? ' is-active' : ''}`}
                onClick={() => handleSelect(lang.code)}
              >
                <span className="lang-selector-label">{lang.label}</span>
                <span className="lang-selector-check" aria-hidden="true">
                  {isActive && (
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M3 8.5L6.2 11.7L13 4.8"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LanguageToggle;
