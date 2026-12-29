import { createBrowserRouter } from 'react-router-dom';

// Vite injects BASE_URL from `vite.config.ts#base`. React Router prefers a
// basename without a trailing slash.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export const router = createBrowserRouter(
  [
    // The wizard is a sibling of AppShell so it can use its own full-page
    // layout — no sidebar, no top bar.
    {
      path: 'setup',
      lazy: () => import('@/routes/Setup').then((m) => ({ Component: m.default })),
    },
    // Identity routes are siblings of AppShell so they render full-page, with no
    // sidebar or top bar. Both no-op (redirect home) on builds without accounts.
    {
      path: 'sign-in',
      lazy: () => import('@/routes/SignIn').then((m) => ({ Component: m.default })),
    },
    {
      path: 'auth/callback',
      lazy: () => import('@/routes/AuthCallback').then((m) => ({ Component: m.default })),
    },
    {
      lazy: () => import('@/components/layout/AppShell').then((m) => ({ Component: m.AppShell })),
      children: [
        {
          index: true,
          lazy: () => import('@/routes/Home').then((m) => ({ Component: m.default })),
        },
        {
          path: 'items',
          lazy: () => import('@/routes/Items').then((m) => ({ Component: m.default })),
        },
        {
          path: 'items/:id',
          lazy: () => import('@/routes/ItemDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'equips',
          lazy: () => import('@/routes/Equips').then((m) => ({ Component: m.default })),
        },
        {
          path: 'equips/:id',
          lazy: () => import('@/routes/EquipDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'weapons',
          lazy: () => import('@/routes/Weapons').then((m) => ({ Component: m.default })),
        },
        {
          path: 'mobs',
          lazy: () => import('@/routes/Mobs').then((m) => ({ Component: m.default })),
        },
        {
          path: 'mobs/:id',
          lazy: () => import('@/routes/MobDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'npcs',
          lazy: () => import('@/routes/Npcs').then((m) => ({ Component: m.default })),
        },
        {
          path: 'npcs/:id',
          lazy: () => import('@/routes/NpcDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'maps',
          lazy: () => import('@/routes/Maps').then((m) => ({ Component: m.default })),
        },
        {
          path: 'maps/:id',
          lazy: () => import('@/routes/MapDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'quests',
          lazy: () => import('@/routes/Quests').then((m) => ({ Component: m.default })),
        },
        {
          path: 'quests/:id',
          lazy: () => import('@/routes/QuestDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'quest-chains',
          lazy: () => import('@/routes/QuestChains').then((m) => ({ Component: m.default })),
        },
        {
          path: 'quest-chains/:id',
          lazy: () => import('@/routes/QuestChainDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'skills',
          lazy: () => import('@/routes/Skills').then((m) => ({ Component: m.default })),
        },
        {
          path: 'skills/:id',
          lazy: () => import('@/routes/SkillDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'characters',
          lazy: () => import('@/routes/Characters').then((m) => ({ Component: m.default })),
        },
        {
          path: 'saved-searches',
          lazy: () => import('@/routes/SavedSearches').then((m) => ({ Component: m.default })),
        },
        {
          path: 'collections',
          lazy: () => import('@/routes/Collections').then((m) => ({ Component: m.default })),
        },
        {
          path: 'collections/:id',
          lazy: () => import('@/routes/CollectionDetail').then((m) => ({ Component: m.default })),
        },
        {
          path: 'settings',
          lazy: () =>
            import('@/routes/settings/SettingsLayout').then((m) => ({ Component: m.default })),
          children: [
            {
              index: true,
              lazy: () => import('@/routes/settings/index').then((m) => ({ Component: m.default })),
            },
            {
              path: 'developer',
              lazy: () =>
                import('@/routes/settings/Developer').then((m) => ({ Component: m.default })),
            },
            {
              path: ':group',
              lazy: () =>
                import('@/routes/settings/SettingsGroup').then((m) => ({ Component: m.default })),
            },
          ],
        },
        {
          path: '*',
          lazy: () => import('@/routes/NotFound').then((m) => ({ Component: m.default })),
        },
      ],
    },
  ],
  { basename },
);
