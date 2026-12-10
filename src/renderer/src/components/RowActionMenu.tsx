import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

export interface RowActionItem {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface RowActionMenuProps {
  actions: RowActionItem[];
  ariaLabel?: string;
}

export const RowActionMenu: React.FC<RowActionMenuProps> = ({
  actions,
  ariaLabel = 'Row actions'
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 186;
    const estHeight = Math.min(280, actions.length * 36 + 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estHeight && rect.top > estHeight;
    const top = openUp ? Math.max(8, rect.top - estHeight - 4) : rect.bottom + 4;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    setCoords({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, actions.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  if (actions.length === 0) return null;

  return (
    <div
      className="row-action-menu"
      style={{ position: 'relative', display: 'inline-flex' }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-sm row-action-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{ padding: '4px 6px', minWidth: 28, justifyContent: 'center' }}
      >
        <MoreVertical size={15} />
      </button>

      {open
        ? createPortal(
            <div
              ref={menuRef}
              className="row-action-popover"
              role="menu"
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                width: 186,
                background: 'var(--ax-surface, #fff)',
                border: '1px solid var(--ax-border, #e2e8f0)',
                borderRadius: 10,
                boxShadow: '0 12px 32px rgba(15, 23, 42, 0.22)',
                padding: 4,
                zIndex: 9999,
                display: 'flex',
                flexDirection: 'column',
                gap: 2
              }}
            >
              {actions.map((act, i) => (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  disabled={act.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    act.onClick();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    width: '100%',
                    textAlign: 'left',
                    padding: '7px 10px',
                    border: 'none',
                    borderRadius: 7,
                    background: 'transparent',
                    cursor: act.disabled ? 'not-allowed' : 'pointer',
                    fontSize: 13,
                    fontWeight: 500,
                    color: act.danger ? '#dc2626' : 'var(--ax-text, #0f172a)',
                    opacity: act.disabled ? 0.45 : 1
                  }}
                  onMouseEnter={(e) => {
                    if (!act.disabled) {
                      e.currentTarget.style.background = act.danger
                        ? 'rgba(220, 38, 38, 0.08)'
                        : 'var(--ax-surface-2, rgba(15, 23, 42, 0.06))';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  {act.icon ? <span style={{ display: 'inline-flex' }}>{act.icon}</span> : null}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </div>
  );
};
