import { EyeOff } from 'lucide-react';
import { Banner } from '@scrolled/design';

export function HiddenEntryBanner({ reason }: { reason: string | null }) {
  return (
    <Banner
      tone="warn"
      icon={EyeOff}
      title="This isn’t available here."
      body={reason ? `The site’s author says: ${reason}` : undefined}
    />
  );
}
