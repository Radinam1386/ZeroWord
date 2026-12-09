import { useRef, useState } from 'react';
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown, X } from 'lucide-react';
import type { Language } from './documents';

export function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={'button ' + className} {...props} />;
}

export function IconButton({ label, children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <Button {...props} className={'icon-button ' + className} aria-label={label} title={label}>{children}</Button>;
}

export function Mark({ variant = 'margin' }: { variant?: 'margin' | 'fold' | 'counter' }) {
  return <span className={'mark mark-' + variant} aria-hidden="true"><i /></span>;
}

export function Segmented({ label, items }: { label: string; items: { label: string; icon?: ReactNode; active: boolean; action: () => void }[] }) {
  return <div className="segmented" role="group" aria-label={label}>{items.map(item =>
    <Button key={item.label} aria-label={item.label} aria-pressed={item.active} title={item.label} onClick={item.action}>
      {item.icon ?? item.label}
    </Button>)}</div>;
}

export type MenuItem = { label: string; icon?: ReactNode; shortcut?: string; selected?: boolean; danger?: boolean; action: () => void };
export function Menu({ label, trigger, items, direction, text = false }: { label: string; trigger: ReactNode; items: MenuItem[]; direction: Language; text?: boolean }) {
  return <Dropdown.Root dir={direction === 'fa' ? 'rtl' : 'ltr'}>
    <Dropdown.Trigger asChild><Button className={text ? 'menu-trigger' : 'icon-button'} aria-label={label} title={label}>{trigger}{text && <ChevronDown size={13} />}</Button></Dropdown.Trigger>
    <Dropdown.Portal><Dropdown.Content align="end" sideOffset={6} collisionPadding={10} className="menu">
      {items.map(item => <Dropdown.Item key={item.label} onSelect={item.action} className={'menu-item' + (item.danger ? ' danger' : '')}>
        {item.icon}<span>{item.label}</span>{item.shortcut && <kbd>{item.shortcut}</kbd>}{item.selected && <Check size={14} />}
      </Dropdown.Item>)}
    </Dropdown.Content></Dropdown.Portal>
  </Dropdown.Root>;
}

export function Modal({ title, description, close, closeLabel, children, tone = '' }: { title: string; description: string; close: () => void; closeLabel: string; children: ReactNode; tone?: string }) {
  const returnFocus = useRef(document.activeElement);
  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="modal-overlay" />
      <Dialog.Content className={'modal ' + tone} onCloseAutoFocus={event => {
        const previous = returnFocus.current;
        if (previous instanceof HTMLElement && previous.isConnected && !previous.closest('[hidden]')) {
          event.preventDefault();
          previous.focus();
        }
      }}>
        <div className="modal-heading">
          <div><Dialog.Title>{title}</Dialog.Title><Dialog.Description>{description}</Dialog.Description></div>
          <Dialog.Close asChild><IconButton label={closeLabel}><X size={18}/></IconButton></Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function Resizer({ label, side, width, setWidth, rtl }: { label: string; side: 'start' | 'end'; width: number; setWidth: (value: number) => void; rtl: boolean }) {
  const [active, setActive] = useState(false);
  const direction = (side === 'start' ? 1 : -1) * (rtl ? -1 : 1);
  const min = side === 'start' ? 156 : 204;
  const max = side === 'start' ? 315 : 350;
  const clamp = (value: number) => setWidth(Math.min(max, Math.max(min, value)));
  return <div className={'resizer' + (active ? ' dragging' : '')} role="separator" aria-label={label} aria-orientation="vertical"
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={width} tabIndex={0}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        clamp(width + (event.key === 'ArrowRight' ? 12 : -12) * direction);
      }
    }}
    onPointerDown={event => {
      const element = event.currentTarget;
      const start = event.clientX;
      element.setPointerCapture(event.pointerId);
      setActive(true);
      const move = (pointer: PointerEvent) => clamp(width + (pointer.clientX - start) * direction);
      const stop = () => {
        setActive(false);
        element.removeEventListener('pointermove', move);
      };
      element.addEventListener('pointermove', move);
      element.addEventListener('lostpointercapture', stop, { once: true });
    }} />;
}

export function EmptyState({ icon, title, copy, children }: { icon: ReactNode; title: string; copy: string; children?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h2>{title}</h2><p>{copy}</p>{children}</div>;
}

export function Range({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return <input type="range" min={min} max={max} value={value} aria-label={label}
    style={{ '--range-progress': (value - min) / (max - min) * 100 + '%' } as CSSProperties}
    onChange={event => onChange(Number(event.currentTarget.value))} />;
}
