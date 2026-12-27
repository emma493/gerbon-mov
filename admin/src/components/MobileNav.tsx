// Phone navigation for the admin: top bar, slide-in menu and bottom tabs.
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { NAV } from '../nav';

const ALL = NAV.flatMap((g) => g.items);
const TABS = ['/', '/creators', '/videos', '/upload']
  .map((to) => ALL.find((i) => i.to === to))
  .filter(Boolean);

export default function MobileNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const title = ALL.find((i) => i.to === pathname)?.label || 'Gerbon Movies';

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <div className="lg:hidden">
      <header className="m-top">
        <button aria-label="Open menu" className="m-icon" onClick={() => setOpen(true)}><Menu size={22} /></button>
        <span className="text-white font-extrabold truncate">{title}</span>
      </header>

      {open && (
        <div className="m-shade" onClick={() => setOpen(false)}>
          <nav className="m-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <span className="text-white font-black">Gerbon Movies</span>
              <button aria-label="Close menu" className="m-icon" onClick={() => setOpen(false)}><X size={22} /></button>
            </div>
            {NAV.map((g) => (
              <div key={g.title}>
                <div className="px-3 mt-4 mb-1 text-[11px] font-bold uppercase tracking-wider text-[#6B6C72]">{g.title}</div>
                {g.items.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
                    className={({ isActive }) => `m-link ${isActive ? 'm-on' : ''}`}>
                    <Icon size={18} /> {label}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </div>
      )}

      <nav className="m-tabs">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `m-tab ${isActive ? 'm-on' : ''}`}>
            <Icon size={20} /> {label}
          </NavLink>
        ))}
        <button className="m-tab" onClick={() => setOpen(true)}><Menu size={20} /> More</button>
      </nav>
    </div>
  );
}
