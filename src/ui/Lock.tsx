import { useEffect, useState } from 'react';
import { unlockWithPin } from '../services/auth';
import { Notice, PinPad } from './components';
import { useApp } from './state';

export function Lock() {
  const { store, refreshUser } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fails, setFails] = useState(0);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setInterval(() => setWait((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(id);
  }, [wait]);

  async function submit(next: string) {
    if (wait > 0) return;
    const user = await unlockWithPin(next);
    if (!user) {
      const count = fails + 1;
      setFails(count);
      setPin('');
      if (count >= 5) {
        setWait(30);
        setFails(0);
        setError('Espera 30 segundos.');
      } else setError('PIN incorrecto');
      return;
    }
    setError(null);
    refreshUser(user);
  }

  return (
    <div className="lock">
      <div>
        <p>Mi Tienda</p>
        <h1>{store?.name}</h1>
        <p style={{ opacity: 0.85, marginTop: 8 }}>Escribe tu PIN para entrar.</p>
      </div>
      <div>
        <PinPad value={pin} onChange={setPin} onFilled={(next) => void submit(next)} />
        {wait > 0 && <Notice tone="warn">Espera {wait} segundos.</Notice>}
        {error && wait === 0 && <Notice tone="bad">{error}</Notice>}
      </div>
    </div>
  );
}
