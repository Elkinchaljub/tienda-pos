import { useState } from 'react';
import { Button, Field, Notice, Sheet } from './components';
import { messageOf } from './labels';

export function ReasonSheet({
  title,
  onClose,
  onSave,
}: {
  title: string;
  onClose: () => void;
  onSave: (reason: string) => Promise<void>;
}) {
  const reasons = ['Cliente se arrepintió', 'Error al cobrar', 'Producto dañado', 'Devolución'];
  const [reason, setReason] = useState(reasons[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        {reasons.map((item) => (
          <button key={item} type="button" className={reason === item ? 'choice on' : 'choice'} onClick={() => setReason(item)}>
            {item}
          </button>
        ))}
        <Field label="Detalle (opcional)" value={note} onChange={setNote} />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button
          variant="danger"
          disabled={busy}
          testId="confirm-void"
          onClick={() => {
            setBusy(true);
            const text = note.trim() ? `${reason}. ${note.trim()}` : reason;
            void onSave(text).catch((err: unknown) => {
              setError(messageOf(err));
              setBusy(false);
            });
          }}
        >
          {busy ? 'Guardando…' : 'Anular'}
        </Button>
      </div>
    </Sheet>
  );
}
