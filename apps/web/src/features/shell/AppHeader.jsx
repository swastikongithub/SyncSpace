import { useEffect, useLayoutEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { ChevronDown, LogOut, Plus, Search } from 'lucide-react';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { Brand } from '../../ui/Brand.jsx';
import { Button } from '../../ui/Button.jsx';
import { Menu } from '../../ui/Menu.jsx';
import { PlySheet } from '../../ui/Ply.jsx';
import { SignOutDialog } from '../account/SignOutDialog.jsx';
import { useWorkspaces } from '../data.js';
import { SearchDialog } from '../search/SearchDialog.jsx';
import { ThemeMenu, useThemeItems } from '../../ui/ThemeMenu.jsx';
import { OfflineNote } from './OfflineNote.jsx';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function WorkspaceSwitcher({ workspace }) {
  const workspaces = useWorkspaces();
  const navigate = useNavigate();
  const items = [
    { heading: 'Your workspaces' },
    ...(workspaces.data ?? []).map((item) => ({
      key: item.id,
      label: item.name,
      hint: item.role,
      current: item.id === workspace?.id,
      onSelect: () => navigate(`/w/${item.id}`),
    })),
    { separator: true },
    { key: 'new', label: 'New workspace', icon: Plus, onSelect: () => navigate('/w?new=1') },
  ];
  return (
    <Menu
      label="Switch workspace"
      align="start"
      items={items}
      trigger={
        <button type="button" className="flex h-11 w-full min-w-0 sm:h-10 items-center gap-1.5 rounded-md px-2 font-semibold text-ink hover:bg-ink/6 active:bg-ink/10 sm:max-w-xs">
          <span dir="auto" className="truncate">{workspace?.name ?? 'Workspace'}</span>
          <ChevronDown aria-hidden="true" size={16} className="flex-none text-graphite" />
        </button>
      }
    />
  );
}

function AccountMenu() {
  const { user } = useAuth();
  const { docs } = useLocalData();
  const [signingOut, setSigningOut] = useState(false);
  const themeItems = useThemeItems('sm:hidden'); // the header has its own switch from there up
  if (!user) return null;
  return (
    <>
      <Menu
        label="Account"
        items={[
          {
            heading: (
              <>
                <span className="block text-base font-semibold text-ink">{user.name}</span>
                {user.email}
              </>
            ),
          },
          { key: 'device', heading: `${docs.size} ${docs.size === 1 ? 'document' : 'documents'} kept on this device` },
          { separator: true, className: 'sm:hidden' },
          ...themeItems,
          { separator: true },
          { key: 'signout', label: 'Sign out…', icon: LogOut, onSelect: () => setSigningOut(true) },
        ]}
        trigger={
          <button type="button" aria-label={`Account: ${user.name}`} className="flex h-11 items-center gap-2 rounded-md px-1.5 sm:h-10 hover:bg-ink/6 active:bg-ink/10 sm:px-2">
            <PlySheet person={user} />
            <span className="hidden max-w-36 truncate text-sm md:inline">{user.name}</span>
          </button>
        }
      />
      <SignOutDialog open={signingOut} onClose={() => setSigningOut(false)} />
    </>
  );
}

/** `workspace` is undefined while it loads, and null on the page that lists them all. */
export function AppHeader({ workspace, inDocument }) {
  const [searching, setSearching] = useState(false);
  const inWorkspace = workspace !== null;

  // The scrollbar's place is kept, so the header stays still when a list grows past the window.
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.overflowY = 'scroll';
    return () => {
      style.overflowY = '';
    };
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-desk">
      <div className="flex h-14 items-center gap-1 px-2 sm:px-4">
        {/* On a phone the mark lies where it does inside a workspace, and with very large text it stands alone. */}
        <div className={`flex flex-none ${inWorkspace ? '' : 'pr-2 max-sm:pl-[9px] max-[14rem]:[&_span]:sr-only'}`}>
          <Brand to={workspace ? `/w/${workspace.id}` : '/w'} compact={inWorkspace} />
        </div>
        {inWorkspace && (
          <div className="min-w-0">
            <WorkspaceSwitcher workspace={workspace} />
          </div>
        )}
        <OfflineNote brief={inDocument} />
        <div className="flex-1" />
        <Button
          variant="tool"
          size="tool"
          onClick={() => setSearching(true)}
          aria-label="Search"
          aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
          className="flex-none"
        >
          <Search aria-hidden="true" size={17} />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden font-ui md:inline">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </Button>
        <div className="hidden sm:block">
          <ThemeMenu />
        </div>
        <AccountMenu />
      </div>
      <SearchDialog open={searching} onClose={() => setSearching(false)} workspaceId={workspace?.id} />
    </header>
  );
}
