import { useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export function Chips<T extends string>({
  options,
  value,
  onChange,
  wrap = true,
  ariaLabel,
}: {
  options: { value: T; label: ReactNode; title?: string }[];
  value: T;
  onChange: (v: T) => void;
  wrap?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className={`chips ${wrap ? 'wrap' : 'scroll'}`} role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={`chip ${o.value === value ? 'active' : ''}`}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Section({ title, hint, children, right }: { title: string; hint?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {right}
      </div>
      {hint ? <p className="hint">{hint}</p> : null}
      {children}
    </section>
  );
}

export function Collapsible({
  title,
  icon,
  children,
  defaultOpen = false,
  testId,
}: {
  title: string;
  icon?: IconName;
  children: ReactNode;
  defaultOpen?: boolean;
  testId?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`collapsible ${open ? 'open' : ''}`} data-testid={testId}>
      <button type="button" className="collapsible-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {icon ? <Icon name={icon} size={18} /> : null}
        <span>{title}</span>
        <span className="chev">
          <Icon name="chevronDown" size={18} />
        </span>
      </button>
      {open ? <div className="collapsible-body">{children}</div> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        {hint ? <span className="hint small">{hint}</span> : null}
      </span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Sheet({ children, onClose, title }: { children: ReactNode; onClose?: () => void; title?: string }) {
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        {title ? <h3 className="sheet-title">{title}</h3> : null}
        {children}
      </div>
    </div>
  );
}

export function Banner({
  tone = 'info',
  icon = 'info',
  children,
  action,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger' | 'accent';
  icon?: IconName;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={`banner ${tone}`}>
      <Icon name={icon} size={20} />
      <div className="banner-body">{children}</div>
      {action}
    </div>
  );
}
