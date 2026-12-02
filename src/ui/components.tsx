import type { ReactNode } from 'react';
import { formatCOP, formatQty, MAX_MONEY } from '../domain/money';

const ART_BG: Record<string, string> = {
  Abarrotes: '#F3E2C2',
  Granos: '#E7D3A1',
  Lácteos: '#D7EEF8',
  Bebidas: '#D9F3E4',
  Snacks: '#FDE7C7',
  Aseo: '#E3E7F8',
  Panadería: '#F8E3C4',
  Proteínas: '#F8DDD6',
  Dulces: '#F8D6EA',
  Otros: '#EEEAE4',
};

export function ProductArt({
  emoji,
  photo,
  category,
  size = 56,
}: {
  emoji: string;
  photo: string | null;
  category: string;
  size?: number;
}) {
  if (photo) {
    return <img className="art photo" src={photo} alt="" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="art"
      style={{ width: size, height: size, background: ART_BG[category] ?? '#EEEAE4', fontSize: Math.round(size * 0.48) }}
    >
      {emoji}
    </span>
  );
}

export function Money({ value, className = '' }: { value: number; className?: string }) {
  return <span className={`money ${className}`.trim()}>{formatCOP(value)}</span>;
}

export function Qty({ qty, unit }: { qty: number; unit?: string }) {
  const unitLabel = !unit || unit === 'und' ? '' : unit === 'lb' ? ' lb' : ' kg';
  return (
    <span>
      {formatQty(qty)}
      {unitLabel}
    </span>
  );
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  disabled,
  type = 'button',
  testId,
  block = true,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'cash' | 'nequi' | 'davi' | 'transfer' | 'fiado' | 'mix';
  disabled?: boolean;
  type?: 'button' | 'submit';
  testId?: string;
  block?: boolean;
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${block ? 'btn-block' : ''}`}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  testId,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  inputMode?: 'text' | 'tel' | 'numeric';
  testId?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        autoFocus={autoFocus}
        data-testid={testId}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function NumPad({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'Borrar'];
  return (
    <div className="pad">
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          className="pad-key"
          data-testid={`pad-${key}`}
          onClick={() => {
            if (key === 'C') onChange(0);
            else if (key === 'Borrar') onChange(Math.floor(value / 10));
            else {
              const next = Number(`${value === 0 ? '' : value}${key}`);
              if (Number.isFinite(next) && next <= MAX_MONEY) onChange(next);
            }
          }}
        >
          {key}
        </button>
      ))}
    </div>
  );
}

export function PinPad({
  value,
  onChange,
  onFilled,
}: {
  value: string;
  onChange: (value: string) => void;
  onFilled?: (pin: string) => void;
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'Borrar'];
  return (
    <div>
      <div className="pin-dots" aria-label="PIN">
        {[0, 1, 2, 3].map((index) => (
          <span key={index} className={index < value.length ? 'dot on' : 'dot'} />
        ))}
      </div>
      <div className="pad">
        {keys.map((key, index) =>
          key === '' ? (
            <span key={index} />
          ) : (
            <button
              key={key}
              type="button"
              className="pad-key"
              data-testid={`pin-${key}`}
              onClick={() => {
                if (key === 'Borrar') onChange(value.slice(0, -1));
                else if (value.length < 4) {
                  const next = value + key;
                  onChange(next);
                  if (next.length === 4) onFilled?.(next);
                }
              }}
            >
              {key}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Back({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="back-row">
      <button type="button" className="icon-btn" onClick={onBack} aria-label="Volver">
        ←
      </button>
      <h1>{title}</h1>
    </div>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'bad' }) {
  return <div className={`notice notice-${tone}`}>{children}</div>;
}

export function Forbidden({ onBack }: { onBack: () => void }) {
  return (
    <div className="empty">
      <div className="empty-icon">🔒</div>
      <p>Solo el dueño puede ver esto.</p>
      <Button onClick={onBack}>Volver a vender</Button>
    </div>
  );
}
