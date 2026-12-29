import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Loader2, Trash2 } from 'lucide-react';
import { Button, NumberStepper, SwatchPicker, TextField } from '@scrolled/design';
import { firstJobOf } from '@scrolled/game-db/domain/jobs';
import { getDbClient, type JobRecord } from '@/db';
import {
  MAX_CHARACTER_LEVEL,
  MIN_CHARACTER_LEVEL,
  type CharacterRecord,
  type CharacterStats,
} from '@/db/user';
import { Modal } from '@/components/collections/Modal';
import { FIELD_LABEL } from '@/components/collections/fieldStyles';
import { useCharacterActions, useCharacters } from '@/hooks/useCharacters';
import { CharacterMonogram } from './CharacterMonogram';
import { CHARACTER_COLORS, nextCharacterColor } from './characterLook';

const STAT_FIELDS: { key: keyof CharacterStats; label: string }[] = [
  { key: 'str', label: 'STR' },
  { key: 'dex', label: 'DEX' },
  { key: 'int', label: 'INT' },
  { key: 'luk', label: 'LUK' },
];

const EMPTY_STATS: Record<keyof CharacterStats, string> = { str: '', dex: '', int: '', luk: '' };

interface CharacterEditorDialogProps {
  open: boolean;
  onClose: () => void;
  /** Omit to add a new character. */
  character?: CharacterRecord | null;
  onDelete?: (character: CharacterRecord) => void;
}

export function CharacterEditorDialog({
  open,
  onClose,
  character,
  onDelete,
}: CharacterEditorDialogProps) {
  const isEdit = !!character;
  const client = useMemo(() => getDbClient(), []);
  const jobsQ = useQuery({
    queryKey: ['db', 'jobs'],
    queryFn: () => client.listJobs(),
    staleTime: Infinity,
  });
  const jobs = jobsQ.data ?? [];
  const existing = useCharacters().data?.length ?? 0;
  const { create, update } = useCharacterActions();

  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CHARACTER_COLORS[0]!.name);
  const [jobId, setJobId] = useState<number | null>(null);
  const [level, setLevel] = useState(1);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [statsOpen, setStatsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(character?.name ?? '');
    setColor(character?.color ?? nextCharacterColor(existing));
    setJobId(character ? character.jobId : (jobs[0]?.id ?? null));
    setLevel(character?.level ?? 1);
    const s = character?.stats;
    const filled = s ? STAT_FIELDS.some((f) => s[f.key] != null) : false;
    setStats(
      s
        ? {
            str: s.str?.toString() ?? '',
            dex: s.dex?.toString() ?? '',
            int: s.int?.toString() ?? '',
            luk: s.luk?.toString() ?? '',
          }
        : EMPTY_STATS,
    );
    setStatsOpen(filled);
    setError(null);
    // Seed once per opening; later list refreshes must not wipe what's typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, character]);

  const pending = create.isPending || update.isPending;
  const hasClasses = jobs.length > 0;

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Name is required.');
      return;
    }
    const parsedStats: Partial<CharacterStats> = {};
    for (const f of STAT_FIELDS) {
      const raw = stats[f.key].trim();
      parsedStats[f.key] = raw === '' ? null : Number(raw);
    }
    const fields = {
      name: trimmed,
      color,
      level,
      stats: parsedStats,
      ...(hasClasses ? { jobId } : {}),
    };
    try {
      if (isEdit) await update.mutateAsync({ id: character!.id, patch: fields });
      else await create.mutateAsync(fields);
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setError(
        /UNIQUE/i.test(message)
          ? `You already have a character named ${trimmed}.`
          : message || "Couldn't save the character.",
      );
    }
  };

  const preview = { name: name || '?', color, level };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${character!.name}` : 'Add character'}
      icon={<CharacterMonogram character={preview} size={40} />}
      footer={
        <>
          {isEdit && onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={Trash2}
              className="text-destructive mr-auto"
              onClick={() => onDelete(character!)}
            >
              Delete
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={submit} disabled={pending || !name.trim()}>
            {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isEdit ? 'Save' : 'Add character'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <TextField
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          maxLength={40}
        />
        <div className="space-y-1.5">
          <span className={FIELD_LABEL}>Colour</span>
          <SwatchPicker
            options={CHARACTER_COLORS.map((c) => ({
              value: c.name,
              label: c.label,
              color: `oklch(0.66 0.14 ${c.hue})`,
            }))}
            value={color}
            onChange={setColor}
          />
        </div>
        <div className="flex flex-wrap items-end gap-4">
          {hasClasses && (
            <label className="min-w-[12rem] flex-1 space-y-1.5">
              <span className={FIELD_LABEL}>Class</span>
              <ClassSelect jobs={jobs} value={jobId} onChange={setJobId} />
            </label>
          )}
          <div className="space-y-1.5">
            <span className={FIELD_LABEL}>Level</span>
            <div>
              <NumberStepper
                ariaLabel="Level"
                value={level}
                min={MIN_CHARACTER_LEVEL}
                max={MAX_CHARACTER_LEVEL}
                onChange={setLevel}
              />
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <button
            type="button"
            className="sc-focus-ring flex items-center gap-1.5 rounded-md text-[13px] font-bold"
            aria-expanded={statsOpen}
            onClick={() => setStatsOpen((v) => !v)}
          >
            {statsOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            Stats <span className="text-muted-foreground font-semibold">· optional</span>
          </button>
          {statsOpen && (
            <div className="grid grid-cols-4 gap-2">
              {STAT_FIELDS.map((f) => (
                <TextField
                  key={f.key}
                  label={f.label}
                  inputMode="numeric"
                  placeholder="—"
                  value={stats[f.key]}
                  onChange={(e) => {
                    if (/^\d*$/.test(e.target.value))
                      setStats((s) => ({ ...s, [f.key]: e.target.value }));
                  }}
                />
              ))}
            </div>
          )}
          <p className="text-muted-foreground text-xs">
            Used to hide gear you can&apos;t wear yet, and INT feeds the magic damage calculation.
            Leave blank to skip.
          </p>
        </div>
        {error && <p className="text-destructive text-xs">{error}</p>}
      </form>
    </Modal>
  );
}

function ClassSelect({
  jobs,
  value,
  onChange,
}: {
  jobs: JobRecord[];
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const groups = useMemo(() => {
    const byFirst = new Map<number, JobRecord[]>();
    for (const j of [...jobs].sort((a, b) => a.id - b.id)) {
      const first = firstJobOf(j.id);
      const list = byFirst.get(first) ?? [];
      list.push(j);
      byFirst.set(first, list);
    }
    return [...byFirst.entries()].map(([first, list]) => ({
      label: jobs.find((j) => j.id === first)?.name ?? list[0]!.name,
      jobs: list,
    }));
  }, [jobs]);
  const known = value == null || jobs.some((j) => j.id === value);

  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      className="sc-focus-ring border-border bg-card h-[38px] w-full rounded-xl border-2 px-2.5 text-sm"
    >
      {!known && <option value={value!}>Not in this library ({value})</option>}
      {groups.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
