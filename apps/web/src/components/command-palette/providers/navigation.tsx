import {
  Bookmark,
  BookmarkCheck,
  Cog,
  Home,
  LogIn,
  LogOut,
  User,
  Wrench,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCurrentUser, useIdentity } from '@scrolled/identity-core/react';
import { CommandGroup, CommandItem as CommandItemPrimitive, ENTITY_HUES } from '@scrolled/design';
import {
  ENTITY_KINDS,
  iconForEntity,
  labelForEntityKind,
  listingRouteForEntity,
} from '@/lib/entityRoutes';
import { useCommandPalette } from '@/stores/useCommandPalette';
import { useFeatures } from '@/hooks/useFeatures';
import { appConfig } from '@/config';
import { getSettingsGroups } from '@/components/settings/settingsGroups';
import { PaletteIcon } from '@/components/command-palette/PaletteIcon';
import { clearlyMeant } from '@/components/command-palette/commandMatch';

interface NavEntry {
  id: string;
  label: string;
  keywords: string[];
  /** Where selecting the entry navigates. Omit for an action-only entry. */
  to?: string;
  /** Run instead of navigating (e.g. sign out). */
  action?: () => void;
  icon: LucideIcon;
  /** Tints the row's tile, for entity pages. */
  hue?: number;
  /** Names that pick this entry after "go to", besides its label. */
  aliases?: string[];
}

const GO_TO = 'go to';

/** "Settings → Appearance" is also "settings appearance" and "appearance". */
function aliasesOf(entry: NavEntry): string[] {
  const [parent, child] = entry.label.split(' → ');
  const sub = child ? [`${parent} ${child}`, child] : [];
  return [...(entry.aliases ?? []), ...sub];
}

function matches(query: string, entry: NavEntry): boolean {
  const q = query.trim().toLowerCase();
  const rest = q.startsWith(`${GO_TO} `) ? q.slice(GO_TO.length + 1).trim() : q;
  if (!rest) return true;
  const hay = [entry.label, ...entry.keywords, ...aliasesOf(entry)].join(' ').toLowerCase();
  return hay.includes(rest);
}

/** Its label on its own, or "go to" plus its label or an alias. */
function phrasesOf(entry: NavEntry): string[] {
  return [entry.label, ...[entry.label, ...aliasesOf(entry)].map((n) => `${GO_TO} ${n}`)];
}

/**
 * Mounted twice: `top` sits above search results and shows only the page the
 * typed text clearly means; `rest` sits below and shows the other matches.
 */
export function NavigationProvider({ placement }: { placement: 'top' | 'rest' }) {
  const navigate = useNavigate();
  const features = useFeatures();
  const query = useCommandPalette((s) => s.query);
  const setOpen = useCommandPalette((s) => s.setOpen);
  const user = useCurrentUser();
  const { logout } = useIdentity();

  const has: Record<string, boolean> = {
    item: features.hasItems,
    equip: features.hasEquips,
    mob: features.hasMobs,
    npc: features.hasNpcs,
    map: features.hasMaps,
    quest: features.hasQuests,
    questChain: features.hasQuestChains,
    skill: features.hasSkills,
  };

  const entries: NavEntry[] = [
    { id: 'nav-home', label: 'Home', keywords: ['index'], to: '/', icon: Home },
    ...ENTITY_KINDS.filter((k) => has[k]).map((k) => ({
      id: `nav-${k}`,
      label: labelForEntityKind(k, true),
      keywords: [k, labelForEntityKind(k).toLowerCase()],
      aliases: [labelForEntityKind(k)],
      to: listingRouteForEntity(k),
      icon: iconForEntity(k),
      hue: ENTITY_HUES[k as keyof typeof ENTITY_HUES],
    })),
    {
      id: 'nav-collections',
      label: 'Collections',
      keywords: ['saved', 'lists'],
      aliases: ['collection'],
      to: '/collections',
      icon: Bookmark,
    },
    {
      id: 'nav-characters',
      label: 'Characters',
      keywords: ['character', 'class', 'level', 'manage'],
      aliases: ['character'],
      to: '/characters',
      icon: Users,
    },
    {
      id: 'nav-saved-searches',
      label: 'Saved searches',
      keywords: ['pinned', 'filters', 'manage'],
      aliases: ['saved search'],
      to: '/saved-searches',
      icon: BookmarkCheck,
    },
    {
      id: 'nav-settings',
      label: 'Settings',
      keywords: ['preferences', 'config', 'theme', 'data', 'backup', 'appearance'],
      to: '/settings',
      icon: Cog,
    },
    ...getSettingsGroups().map((g) => ({
      id: `nav-settings-${g.id}`,
      label: `Settings → ${g.label}`,
      keywords: g.sections.flatMap((section) => [section.label.toLowerCase(), ...section.keywords]),
      to: `/settings/${g.id}`,
      icon: g.icon,
    })),
    {
      id: 'nav-settings-appearance',
      label: 'Settings → Appearance',
      keywords: ['theme', 'dark', 'light', 'accent', 'ids'],
      to: '/settings/look#appearance',
      icon: Cog,
    },
    {
      id: 'nav-settings-customization',
      label: 'Settings → Customization',
      keywords: ['tooltips', 'hover', 'fields', 'preview', 'customize'],
      to: '/settings/look#customization',
      icon: Cog,
    },
    {
      id: 'nav-settings-import',
      label: appConfig.features.enableUserImport
        ? 'Settings → Import & Export'
        : 'Settings → Backup',
      keywords: appConfig.features.enableUserImport
        ? ['backup', 'export', 'import', 'restore']
        : ['backup', 'export'],
      to: '/settings/library#import-export',
      icon: Cog,
    },
    {
      id: 'nav-settings-developer',
      label: 'Settings → Developer',
      keywords: ['debug', 'parser', 'wz', 'tree', 'troubleshoot', 'diagnostics'],
      to: '/settings/developer',
      icon: Wrench,
    },
    ...accountEntries(),
  ];

  function accountEntries(): NavEntry[] {
    if (!appConfig.features.accountMenu) return [];
    if (!user.isAuthenticated) {
      return [
        {
          id: 'nav-sign-in',
          label: 'Sign in',
          keywords: ['login', 'account', 'sign in'],
          to: '/sign-in',
          icon: LogIn,
        },
      ];
    }
    return [
      {
        id: 'nav-account',
        label: 'Account',
        keywords: ['profile', 'user', 'settings'],
        to: '/settings/account#account',
        icon: User,
      },
      {
        id: 'nav-sign-out',
        label: 'Sign out',
        keywords: ['logout', 'sign out', 'log off'],
        action: () => void logout(),
        icon: LogOut,
      },
    ];
  }

  const [meant] = clearlyMeant(
    query,
    entries.map((e) => ({ id: e.id, phrases: phrasesOf(e) })),
  );
  const visible =
    placement === 'top'
      ? entries.filter((e) => e.id === meant)
      : entries.filter((e) => e.id !== meant && matches(query, e));
  if (visible.length === 0) return null;

  return (
    <CommandGroup heading="Go to">
      {visible.map((e) => {
        const Icon = e.icon;
        return (
          <CommandItemPrimitive
            key={e.id}
            value={e.id}
            keywords={[e.label, ...e.keywords]}
            onSelect={() => {
              if (e.action) e.action();
              else if (e.to) navigate(e.to);
              setOpen(false);
            }}
          >
            <PaletteIcon icon={Icon} hue={e.hue} />
            <span>{e.label}</span>
          </CommandItemPrimitive>
        );
      })}
    </CommandGroup>
  );
}
