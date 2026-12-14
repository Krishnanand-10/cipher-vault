import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface DateInputProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoDate(val: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return null;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function DateInput({
  id,
  label,
  value,
  onChange,
  placeholder = 'YYYY-MM-DD',
  disabled = false,
}: DateInputProps) {
  const [open, setOpen] = useState(false);
  const parsed = useMemo(() => parseIsoDate(value), [value]);
  const [viewDate, setViewDate] = useState<Date>(() => parsed ?? new Date());
  const rootRef = useRef<HTMLDivElement | null>(null);
  const generatedId = useId();
  const triggerId = id ?? generatedId;

  useEffect(() => {
    if (parsed) {
      setViewDate(parsed);
    }
  }, [parsed]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = toIsoDate(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

  const monthLabel = viewDate.toLocaleString(undefined, { month: 'long', year: 'numeric' });

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDayOffset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  return (
    <div className="field" ref={rootRef}>
      {label && (
        <label className="field-label" htmlFor={triggerId}>
          <span>{label}</span>
        </label>
      )}
      <div className="custom-control">
        <button
          id={triggerId}
          type="button"
          className="custom-control-trigger mono"
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span style={{ color: value ? 'var(--text-primary)' : 'var(--text-muted)' }}>
            {value || placeholder}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {value && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear date"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange('');
                  }
                }}
                style={{ display: 'inline-flex', color: 'var(--text-muted)' }}
              >
                <X size={14} />
              </span>
            )}
            <Calendar size={15} style={{ color: 'var(--text-muted)' }} />
          </span>
        </button>

        {open && (
          <div className="custom-popover calendar-popover" role="dialog" aria-label="Choose date">
            <div className="calendar-header">
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-sm"
                aria-label="Previous month"
                onClick={() => setViewDate(new Date(year, month - 1, 1))}
              >
                <ChevronLeft size={15} />
              </button>
              <span style={{ fontWeight: 600, fontSize: 13 }}>{monthLabel}</span>
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-sm"
                aria-label="Next month"
                onClick={() => setViewDate(new Date(year, month + 1, 1))}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <div className="calendar-grid">
              {WEEKDAYS.map((day) => (
                <div key={day} className="calendar-weekday">
                  {day}
                </div>
              ))}
              {cells.map((day, idx) => {
                if (day === null) {
                  return <div key={`blank-${idx}`} />;
                }
                const iso = toIsoDate(year, month, day);
                const isSelected = iso === value;
                const isToday = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`calendar-day ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
