import { Monitor, Moon, Sun } from 'lucide-react';
import { setThemePreference, useTheme } from '../app/theme.js';
import { Menu } from './Menu.jsx';

const CHOICES = [
  { key: 'system', label: 'Match this device', icon: Monitor },
  { key: 'light', label: 'Light', icon: Sun },
  { key: 'dark', label: 'Dark', icon: Moon },
];

/** The three choices as menu items, for the switch below and for the account menu on phones. */
export function useThemeItems(className) {
  const { preference } = useTheme();
  return CHOICES.map((choice) => ({
    key: choice.key,
    label: choice.label,
    icon: choice.icon,
    className,
    checked: choice.key === preference,
    onSelect: () => setThemePreference(choice.key),
  }));
}

/** The colour theme switch: system, light or dark. */
export function ThemeMenu({ className = '', side, align }) {
  const { preference, theme } = useTheme();
  const items = useThemeItems();
  const Icon = theme === 'dark' ? Moon : Sun;
  const current = CHOICES.find((choice) => choice.key === preference);
  return (
    <Menu
      label="Theme"
      side={side}
      align={align}
      items={items}
      trigger={
        <button
          type="button"
          aria-label={`Theme: ${current.label}${preference === 'system' ? ` (${theme})` : ''}`}
          title="Theme"
          className={`grid h-11 w-10 sm:h-10 place-items-center rounded-md text-graphite hover:bg-ink/6 hover:text-ink active:bg-ink/10 ${className}`}
        >
          <Icon aria-hidden="true" size={18} />
        </button>
      }
    />
  );
}
