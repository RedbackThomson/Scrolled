import { useEffect, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Eye, Plus } from 'lucide-react';
import { Button, Chip, Icon, Popover, PopoverItem, ToggleListItem } from '@scrolled/design';
import {
  CONTENT_TYPE_DEFS,
  CONTENT_TYPES,
  type ContentRule,
  type ContentType,
} from '@scrolled/game-db/db/content';
import { getAdmin } from '@/lib/client';
import { updateRule } from '@/lib/edits';
import { newId } from '@/lib/text';
import { useApplied } from '@/lib/useApplied';
import { useDraft } from '@/stores/draft';
import { useUi } from '@/stores/ui';
import { unseenCount, useRules } from '@/components/rules/useRules';

function NewRuleMenu({ onPick }: { onPick: (type: ContentType, action: 'hide' | 'keep') => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const pick = (type: ContentType, action: 'hide' | 'keep') => {
    setOpen(false);
    onPick(type, action);
  };
  return (
    <div ref={ref} className="relative">
      <Button fullWidth icon={Plus} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        New rule
      </Button>
      {open && (
        <Popover
          className="absolute inset-x-0 top-[calc(100%+8px)] z-30 p-1.5"
          arrow="top"
          arrowLeft={130}
        >
          <div className="text-muted-foreground px-2.5 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-[.04em]">
            Hide or keep
          </div>
          {CONTENT_TYPES.map((t) => (
            <PopoverItem key={t} onClick={() => pick(t, 'hide')}>
              Hide {CONTENT_TYPE_DEFS[t].many}…
            </PopoverItem>
          ))}
          <PopoverItem icon={<Icon icon={Eye} size={14} />} onClick={() => pick('quest', 'keep')}>
            Keep quests…
          </PopoverItem>
        </Popover>
      )}
    </div>
  );
}

export function RuleList() {
  const { mine, starters, all } = useRules();
  const applied = useApplied();
  const change = useDraft((s) => s.change);
  const ui = useUi();
  const counts = useQueries({
    queries: all.map((r) => ({
      queryKey: ['ruleCount', applied, r.type, r.match, r.conditions],
      queryFn: () => getAdmin().ruleView(r, { limit: 0 }),
      enabled: applied >= 0,
    })),
  });
  const countOf = new Map(all.map((r, i) => [r.id, counts[i]?.data]));

  const toggle = (r: ContentRule, enabled: boolean) => {
    change((f) => updateRule(f, { ...r, enabled }));
    ui.notify(`${enabled ? 'Turned on' : 'Turned off'} “${r.name}”`, true);
  };
  const create = (type: ContentType, action: 'hide' | 'keep') => {
    const rule: ContentRule = {
      id: newId('r'),
      name: `${action === 'hide' ? 'Hide' : 'Keep'} ${CONTENT_TYPE_DEFS[type].many}`,
      enabled: true,
      action,
      type,
      match: 'all',
      conditions: [],
    };
    change((f) => updateRule(f, rule));
    ui.set({ ruleId: rule.id });
  };

  const item = (r: ContentRule) => {
    const view = countOf.get(r.id);
    const many = CONTENT_TYPE_DEFS[r.type].many;
    const fresh = view ? unseenCount(r, view.ids) : null;
    return (
      <ToggleListItem
        key={r.id}
        title={r.name}
        subtitle={
          r.enabled && view
            ? `${r.action === 'keep' ? 'Keeps' : 'Hides'} ${view.count.toLocaleString()} ${view.count === 1 ? CONTENT_TYPE_DEFS[r.type].one : many}`
            : `${r.action === 'keep' ? 'Keep' : 'Hide'} ${many}`
        }
        badge={fresh ? <Chip tone="gold">{fresh.toLocaleString()} new</Chip> : undefined}
        checked={r.enabled}
        switchLabel={`${r.name} on or off`}
        active={ui.ruleId === r.id}
        onSelect={() => ui.set({ ruleId: r.id })}
        onCheckedChange={(on) => toggle(r, on)}
      />
    );
  };

  return (
    <aside className="border-muted flex w-[300px] flex-none flex-col gap-1 overflow-auto border-r-[1.5px] p-4">
      <NewRuleMenu onPick={create} />
      {mine.length > 0 && (
        <>
          <div className="text-muted-foreground mx-2 mb-1 mt-3 text-xs font-bold">Your rules</div>
          {mine.map(item)}
        </>
      )}
      {starters.length > 0 && (
        <>
          <div className="text-muted-foreground mx-2 mt-3 text-xs font-bold">Starter rules</div>
          <div className="text-muted-foreground mx-2 mb-1 text-xs">Off until you turn them on.</div>
          {starters.map(item)}
        </>
      )}
    </aside>
  );
}
