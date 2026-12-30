import { useState } from 'react';
import { Button, NumberField, Segmented } from '@scrolled/design';
import type { Price } from '@scrolled/game-db/db/content';
import { EntitySearch } from '@/components/entry/EntitySearch';

const INT_MAX = 2_147_483_647;

/** Sets a price in mesos or as a number of another item. */
export function PriceEditor({
  price,
  onSave,
  onCancel,
}: {
  price: Price | undefined;
  onSave: (next: Price | undefined) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<'mesos' | 'item' | 'none'>(
    !price ? 'mesos' : 'mesos' in price ? 'mesos' : 'item',
  );
  const [mesos, setMesos] = useState<number | null | undefined>(
    price && 'mesos' in price ? price.mesos : null,
  );
  const [item, setItem] = useState(price && 'item' in price ? price.item : null);
  const [amount, setAmount] = useState<number | null | undefined>(
    price && 'amount' in price ? price.amount : 1,
  );
  const next: Price | undefined | null =
    kind === 'none'
      ? undefined
      : kind === 'mesos'
        ? mesos != null
          ? { mesos }
          : null
        : item && amount != null
          ? { item, amount }
          : null;
  return (
    <div className="bg-muted flex flex-col gap-2 rounded-xl p-2">
      <Segmented
        size="sm"
        value={kind}
        onChange={(v) => setKind(v as typeof kind)}
        options={[
          { value: 'mesos', label: 'Mesos' },
          { value: 'item', label: 'An item' },
          { value: 'none', label: 'No price' },
        ]}
      />
      {kind === 'mesos' && (
        <NumberField
          size="sm"
          variant="sunken"
          autoFocus
          aria-label="Price in mesos"
          value={mesos ?? null}
          min={0}
          max={INT_MAX}
          unit="mesos"
          onChange={setMesos}
        />
      )}
      {kind === 'item' && (
        <>
          <EntitySearch
            label="Item asked for"
            types={['item', 'equip']}
            value={item}
            onChange={(e) => setItem(e ? { id: e.id, name: e.name } : null)}
          />
          <NumberField
            size="sm"
            variant="sunken"
            aria-label="How many"
            leading={<span className="text-muted-foreground text-xs font-semibold">How many</span>}
            value={amount ?? null}
            min={1}
            max={INT_MAX}
            onChange={setAmount}
          />
        </>
      )}
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" disabled={next === null} onClick={() => onSave(next ?? undefined)}>
          Save
        </Button>
      </div>
    </div>
  );
}
