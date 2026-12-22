import { NavLink } from 'react-router-dom';
import { NAV } from '../nav';

const linkBase =
  'flex items-center gap-3 px-3.5 py-2 rounded-[10px] text-[14px] font-semibold transition-colors no-underline';
const linkIdle = 'text-[#A1A2A7] hover:bg-white/[0.06] hover:text-white';
const linkActive = 'bg-[#FF2B55]/[0.12] text-white';

export default function Sidebar() {
  return (
    <aside
      className="w-[248px] shrink-0 min-h-screen flex flex-col px-4 py-5 max-lg:hidden"
      style={{ background: '#16171D', borderRight: '1px solid rgba(255,255,255,0.08)' }}
    >
      <div className="px-2 mb-6 text-white text-[19px] font-black tracking-tight">Gerbon Movies</div>
      <nav className="flex flex-col gap-1">
        {NAV.map((group) => (
          <div key={group.title} className="flex flex-col gap-1">
            <div className="px-3.5 mt-3 mb-1 text-[11px] font-bold uppercase tracking-wider text-[#6B6C72]">{group.title}</div>
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) => `${linkBase} ${isActive ? linkActive : linkIdle}`}>
                <Icon size={18} strokeWidth={2.2} />
                {label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}
