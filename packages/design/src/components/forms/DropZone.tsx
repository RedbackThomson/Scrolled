import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { CircleAlert, FolderOpen, type LucideIcon } from 'lucide-react';
import { Button } from '../core/Button';
import { Icon } from '../core/Icon';
import { HopLoader } from '../feedback/HopLoader';
import { cn } from '../../lib/cn';
import { checkDroppedFiles, countFolders } from './dropFiles';

export interface DropZoneProps {
  /** File-name endings accepted, e.g. `['.scrolled-dataset']`. Empty accepts any file. */
  extensions: string[];
  /** How the accepted file is named in messages, e.g. "a .scrolled-dataset file" */
  kind: string;
  multiple?: boolean;
  /** The file picker's `accept`; defaults to the extensions */
  accept?: string;
  onFiles: (files: File[]) => void;
  title: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  buttonLabel: string;
  buttonIcon?: LucideIcon;
  /** busy shows a loader in place of the button while the file is used */
  status?: 'idle' | 'busy';
  busyLabel?: string;
  /** A failure from using the file, shown like a rejected drop */
  error?: ReactNode;
  /** Fill the parent so a drop anywhere on it counts; the card stays centred */
  area?: boolean;
  size?: 'md' | 'sm';
  className?: string;
}

function hasFiles(e: DragEvent) {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files');
}

/**
 * Accepts a file dropped onto it or chosen with its button, and says plainly
 * what to use instead when the drop is a wrong file, a folder or too many.
 */
export function DropZone({
  extensions,
  kind,
  multiple = false,
  accept,
  onFiles,
  title,
  hint,
  icon,
  buttonLabel,
  buttonIcon = FolderOpen,
  status = 'idle',
  busyLabel = 'Opening',
  error,
  area,
  size = 'md',
  className,
}: DropZoneProps) {
  const input = useRef<HTMLInputElement>(null);
  // dragenter and dragleave also fire for every child the pointer crosses.
  const depth = useRef(0);
  const [over, setOver] = useState(false);
  const [rejected, setRejected] = useState<string | null>(null);
  const busy = status === 'busy';
  const message = busy ? null : (rejected ?? error);
  const sm = size === 'sm';

  const take = (files: File[], folders: number) => {
    if (busy) return;
    const check = checkDroppedFiles(files, folders, { extensions, multiple, kind });
    if (!check.ok) {
      setRejected(check.reason);
      return;
    }
    setRejected(null);
    onFiles(check.files);
  };

  const pick = () => {
    if (!busy) input.current?.click();
  };

  return (
    <div
      data-dropzone=""
      className={cn(area && 'grid h-full w-full place-items-center p-6', className)}
      onDragEnter={(e) => {
        if (!hasFiles(e) || busy) return;
        e.preventDefault();
        depth.current += 1;
        setOver(true);
      }}
      onDragOver={(e) => {
        if (!hasFiles(e) || busy) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        depth.current = 0;
        setOver(false);
        if (busy) return;
        take(Array.from(e.dataTransfer.files), countFolders(e.dataTransfer.items));
      }}
    >
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) pick();
        }}
        className={cn(
          'flex flex-col items-center justify-center rounded-[18px] border-2 border-dashed text-center transition-colors',
          sm ? 'gap-1.5 px-4 py-4' : 'w-full max-w-[460px] gap-2.5 px-6 py-8',
          over
            ? 'border-[var(--accent)] bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]'
            : message
              ? 'border-[color-mix(in_oklab,var(--danger)_55%,transparent)]'
              : 'border-[var(--border-1)] bg-[var(--surface-card)]',
        )}
      >
        {icon && !sm && (
          <span className="pointer-events-none text-[var(--accent-text)]">
            <Icon icon={icon} size={30} />
          </span>
        )}
        <div
          className={cn(
            'font-display pointer-events-none font-semibold',
            sm ? 'text-sm' : 'text-lg',
          )}
        >
          {over ? 'Drop to open' : title}
        </div>
        {hint && !over && (
          <div className="pointer-events-none text-[12.5px] leading-snug text-[var(--text-2)]">
            {hint}
          </div>
        )}
        <div aria-live="polite" className="contents">
          {busy ? (
            <HopLoader label={busyLabel} size={sm ? 32 : 48} />
          ) : (
            <Button
              size={sm ? 'sm' : 'md'}
              variant={sm ? 'secondary' : 'primary'}
              icon={buttonIcon}
              onClick={pick}
            >
              {buttonLabel}
            </Button>
          )}
          {message && (
            <div
              role="alert"
              className="flex items-start gap-1.5 text-left text-[12.5px] font-semibold text-[var(--danger)]"
            >
              <span className="mt-px flex-none">
                <Icon icon={CircleAlert} size={14} />
              </span>
              <span>{message}</span>
            </div>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={accept ?? (extensions.join(',') || undefined)}
        multiple={multiple}
        className="hidden"
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) take(files, 0);
        }}
      />
    </div>
  );
}
