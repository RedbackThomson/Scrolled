import { EntryPanel } from '@/components/browse/EntryPanel';
import { LinkPicker } from '@/components/browse/LinkPicker';
import { useLinkPicker } from '@/components/browse/useLinkPicker';
import { RuleEditor } from '@/components/rules/RuleEditor';
import { RuleList } from '@/components/rules/RuleList';
import { useRules } from '@/components/rules/useRules';
import { useUi } from '@/stores/ui';

export function RulesView() {
  const { all } = useRules();
  const ruleId = useUi((s) => s.ruleId);
  const entry = useUi((s) => s.entry);
  const rule = all.find((r) => r.id === ruleId);
  const picker = useLinkPicker();
  return (
    <>
      <RuleList />
      {rule ? (
        <RuleEditor key={rule.id} rule={rule} />
      ) : (
        <div className="text-muted-foreground flex-1 pt-16 text-center text-sm">
          Pick a rule or start a new one.
        </div>
      )}
      {rule && entry?.type === rule.type && (
        <EntryPanel
          key={`${entry.type}:${entry.id}`}
          type={entry.type}
          id={entry.id}
          picker={picker}
        />
      )}
      <LinkPicker state={picker} />
    </>
  );
}
