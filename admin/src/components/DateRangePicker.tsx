import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { LABELS, PRESETS, iso, pretty, setChoice, useRange } from '../lib/dateRange';

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const shiftMonth = (month: string, n: number) => {
  const d = new Date(month);
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
};

export default function DateRangePicker() {
  const range = useRange();
  const today = iso(new Date());
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to); // '' while the second date is not picked
  const [month, setMonth] = useState(monthStart(range.to));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);

  const toggle = () => {
    setFrom(range.from); setTo(range.to); setMonth(monthStart(range.to)); setOpen(!open);
  };
  const pickDay = (day: string) => {
    if (to || day < from) { setFrom(day); setTo(''); } else setTo(day);
  };
  const pickPreset = (preset: string) => { setChoice({ preset }); setOpen(false); };

  const first = new Date(month);
  const blanks = (first.getUTCDay() + 6) % 7; // week starts Monday
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, '0')}`);
  const arrow = 'p-2 rounded-[8px] text-[#E4E4E7] hover:bg-white/10 disabled:opacity-30';

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={toggle} aria-expanded={open}
        className="flex items-center gap-2 rounded-[10px] border border-[#2A2A30] bg-[#18181B] px-3.5 py-2.5 text-[13px] font-bold text-white hover:border-[#FF2B55]/60">
        <CalendarDays size={16} className="text-[#FF2B55]" />
        {range.label}
        <ChevronDown size={14} className="text-[#8B8B94]" />
      </button>

      {open && (
        <div role="dialog" aria-label="Choose dates"
          className="fixed inset-x-3 bottom-3 z-[60] max-h-[85dvh] overflow-y-auto rounded-[16px] border border-[#2A2A30] bg-[#18181B] shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:flex sm:w-[440px]">
          <div className="flex flex-wrap gap-1 border-b border-[#2A2A30] p-2 sm:w-[140px] sm:flex-col sm:flex-nowrap sm:border-b-0 sm:border-r">
            {PRESETS.map((p) => (
              <button key={p} type="button" onClick={() => pickPreset(p)}
                className={`rounded-[8px] px-3 py-2 text-left text-[13px] font-semibold ${range.preset === p ? 'bg-[#FF2B55] text-white' : 'text-[#A1A2A7] hover:bg-white/5'}`}>
                {LABELS[p]}
              </button>
            ))}
          </div>

          <div className="flex-1 p-3">
            <div className="flex items-center justify-between">
              <button type="button" aria-label="Previous month" className={arrow} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
              <p className="text-[13px] font-bold text-white">{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
              <button type="button" aria-label="Next month" className={arrow} disabled={month >= monthStart(today)} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
            </div>

            <div className="mt-2 grid grid-cols-7 gap-y-1 text-center text-[12px]">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="py-1 text-[#8B8B94]">{d}</span>)}
              {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
              {days.map((day) => {
                const edge = day === from || day === to;
                const inside = to && day > from && day < to;
                return (
                  <button key={day} type="button" disabled={day > today} onClick={() => pickDay(day)}
                    aria-label={pretty(day)} aria-pressed={edge || !!inside}
                    className={`h-9 font-semibold disabled:text-white/20 ${edge ? 'rounded-[8px] bg-[#FF2B55] text-white' : inside ? 'bg-[#FF2B55]/20 text-white' : 'rounded-[8px] text-[#E4E4E7] enabled:hover:bg-white/10'} ${day === today && !edge ? 'ring-1 ring-inset ring-[#FF2B55]/60' : ''}`}>
                    {Number(day.slice(8))}
                  </button>
                );
              })}
            </div>

            <p className="mt-3 text-[12px] text-[#8B8B94]">
              From <b className="text-white">{pretty(from)}</b> to <b className="text-white">{to ? pretty(to) : 'pick a date'}</b>
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-[8px] px-3 py-2 text-[13px] font-bold text-[#A1A2A7] hover:bg-white/5">Cancel</button>
              <button type="button"
                onClick={() => { setChoice({ preset: 'custom', from, to: to || from }); setOpen(false); }}
                className="rounded-[8px] bg-[#FF2B55] px-4 py-2 text-[13px] font-bold text-white">Apply</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
