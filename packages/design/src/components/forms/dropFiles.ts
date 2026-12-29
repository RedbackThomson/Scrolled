/** What a drop zone does with what was dropped: the files to use, or why not. */
export type DropCheck = { ok: true; files: File[] } | { ok: false; reason: string };

export interface DropRules {
  /** File-name endings that are accepted, e.g. `.scrolled-dataset`. Empty accepts any file. */
  extensions: string[];
  multiple: boolean;
  /** How the accepted file is named in messages, e.g. "a .scrolled-dataset file". */
  kind: string;
}

export function checkDroppedFiles(files: File[], folders: number, rules: DropRules): DropCheck {
  if (folders > 0) return { ok: false, reason: `That’s a folder. Drop ${rules.kind} instead.` };
  if (files.length === 0) return { ok: false, reason: `Nothing to open. Drop ${rules.kind}.` };
  if (!rules.multiple && files.length > 1) {
    return { ok: false, reason: `That’s ${files.length} files. Drop just ${rules.kind}.` };
  }
  const wrong = rules.extensions.length
    ? files.find((f) => !rules.extensions.some((ext) => f.name.toLowerCase().endsWith(ext)))
    : undefined;
  if (wrong)
    return { ok: false, reason: `“${wrong.name}” can’t be opened here. Use ${rules.kind}.` };
  return { ok: true, files };
}

/** Counts folders in a drop; browsers list a folder as a file with no type. */
export function countFolders(items: DataTransferItemList | undefined): number {
  if (!items) return 0;
  let n = 0;
  for (const item of Array.from(items)) {
    const entry = (
      item as { webkitGetAsEntry?: () => { isDirectory: boolean } | null }
    ).webkitGetAsEntry?.();
    if (entry?.isDirectory) n++;
  }
  return n;
}
