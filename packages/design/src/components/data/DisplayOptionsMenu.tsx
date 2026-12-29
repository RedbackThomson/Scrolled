// The display options popover — the list toolbar control that holds ordering,
// column visibility and (eventually) grouping. The body is portaled so it
// escapes the table wrapper's overflow clip.

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp, Settings2 } from 'lucide-react';
import { Select } from '../forms/Select';
import { PopoverPanel } from '../overlays/PopoverPanel';
import { usePopover } from '../../lib/usePopover';
import { cn } from '../../lib/cn';
import { toolbarIconButton } from '../../lib/toolbarStyles';

type SortDir = 'asc' | 'desc';

export interface DisplayOptionsColumn {
  id: string;
  label: string;
  icon?: LucideIcon;
}

export interface DisplayOptionsMenuProps {
  /** Columns the list can sort by */
  sortColumns: readonly DisplayOptionsColumn[];
  sort: string;
  dir: SortDir;
  onSortChange: (sort: string, dir: SortDir) => void;
  /** Columns the reader can show or hide */
  columns: readonly (DisplayOptionsColumn & { visible: boolean })[];
  onToggleColumn: (id: string, visible: boolean) => void;
}

export function DisplayOptionsMenu({
  sortColumns,
  sort,
  dir,
  onSortChange,
  columns,
  onToggleColumn,
}: DisplayOptionsMenuProps) {
  const { open, setOpen, coords, triggerRef, popoverRef } = usePopover<
    HTMLButtonElement,
    HTMLDivElement
  >();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={toolbarIconButton(open)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Display options"
        title="Display options"
      >
        <Settings2 className="h-4 w-4" />
      </button>
      {open && (
        <PopoverPanel
          label="Display options"
          onClose={() => setOpen(false)}
          panelRef={popoverRef}
          coords={coords}
          widthClassName="w-72"
          align="right"
          className="p-3"
        >
          {/* Grouping has no options yet; the rows hold its place. */}
          <Row label="Grouping">
            <Select disabled size="sm" className="w-32">
              <option>No grouping</option>
            </Select>
          </Row>
          <Row label="Sub-grouping">
            <Select disabled size="sm" className="w-32">
              <option>No grouping</option>
            </Select>
          </Row>

          <Row label="Ordering">
            <div className="flex items-center gap-1.5">
              <Select
                value={sort}
                onChange={(e) => onSortChange(e.target.value, dir)}
                size="sm"
                className="w-32"
                aria-label="Sort column"
              >
                {sortColumns.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.label}
                  </option>
                ))}
              </Select>
              <DirectionToggle dir={dir} onChange={(d) => onSortChange(sort, d)} />
            </div>
          </Row>

          {columns.length > 0 && (
            <div className="mt-3 border-t pt-3">
              <div className="text-muted-foreground mb-2 text-xs font-medium uppercase tracking-wide">
                Display properties
              </div>
              <div className="flex flex-wrap gap-1.5">
                {columns.map((col) => {
                  const Icon = col.icon;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => onToggleColumn(col.id, !col.visible)}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-full border-2 px-2.5 text-xs font-semibold transition-colors',
                        col.visible
                          ? 'border-primary/50 bg-primary/10 text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:bg-muted',
                      )}
                      aria-pressed={col.visible}
                    >
                      {Icon && <Icon className="h-3 w-3" />}
                      <span>{col.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </PopoverPanel>
      )}
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

function DirectionToggle({ dir, onChange }: { dir: SortDir; onChange: (next: SortDir) => void }) {
  return (
    <div className="bg-muted inline-flex h-8 items-center gap-0.5 rounded-md p-[3px]">
      <button
        type="button"
        onClick={() => onChange('asc')}
        aria-label="Ascending"
        aria-pressed={dir === 'asc'}
        className={cn(
          'inline-flex h-full w-7 items-center justify-center rounded-[9px]',
          dir === 'asc' ? 'bg-card text-foreground shadow-float' : 'text-muted-foreground',
        )}
      >
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onChange('desc')}
        aria-label="Descending"
        aria-pressed={dir === 'desc'}
        className={cn(
          'inline-flex h-full w-7 items-center justify-center rounded-[9px]',
          dir === 'desc' ? 'bg-card text-foreground shadow-float' : 'text-muted-foreground',
        )}
      >
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
