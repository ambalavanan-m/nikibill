import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

export interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  actions: PaletteAction[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, actions }) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const filtered = actions.filter(
    (a) =>
      a.label.toLowerCase().includes(query.toLowerCase()) ||
      (a.hint ?? '').toLowerCase().includes(query.toLowerCase())
  );

  return (
    <ModalDialog open={open} onClose={onClose} title="Quick Command Palette (Ctrl+K)">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Search size={16} />
        <input
          className="input"
          autoFocus
          placeholder="Jump to Sale, POS, Parties, Items, GSTR-1, Settings..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflowY: 'auto' }}>
        {filtered.map((a) => (
          <button
            key={a.id}
            type="button"
            className="nav-btn"
            style={{ justifyContent: 'space-between', border: '1px solid var(--ax-border)' }}
            onClick={() => {
              a.run();
              onClose();
            }}
          >
            <span>{a.label}</span>
            {a.hint ? (
              <span style={{ fontSize: 12, color: 'var(--ax-text-muted)' }}>{a.hint}</span>
            ) : null}
          </button>
        ))}
        {filtered.length === 0 ? (
          <div style={{ padding: 16, textAlign: 'center', color: 'var(--ax-text-muted)' }}>
            No matching commands
          </div>
        ) : null}
      </div>
    </ModalDialog>
  );
};
