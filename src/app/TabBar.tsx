import { NavLink } from 'react-router-dom';
import { Sparkles, ShoppingBag, Layers, Shirt } from 'lucide-react';
import { t } from '@/i18n';
import { cx } from '@/components/ui';

const TABS = [
  { to: '/typ', label: 'nav.type', Icon: Sparkles },
  { to: '/shop', label: 'nav.shop', Icon: ShoppingBag },
  { to: '/outfits', label: 'nav.outfits', Icon: Layers },
  { to: '/schrank', label: 'nav.wardrobe', Icon: Shirt },
];

export function TabBar() {
  return (
    <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-40 px-4 safe-bottom pointer-events-none">
      <ul className="pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-1 rounded-full bg-card/85 p-1.5 shadow-float ring-1 ring-black/5 backdrop-blur-xl">
        {TABS.map(({ to, label, Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              className={({ isActive }) =>
                cx(
                  'flex h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition',
                  isActive ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink',
                )
              }
            >
              <Icon className="size-[22px]" strokeWidth={1.8} aria-hidden />
              {t(label)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
