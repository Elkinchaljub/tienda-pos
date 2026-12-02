import { useState } from 'react';
import type { TaxRegime } from '../domain/types';
import { setupStore } from '../services/auth';
import { Button, Field, Notice, PinPad } from './components';
import { LegalDoc } from './Legal';
import { messageOf, REGIMES } from './labels';
import { useApp } from './state';

export function Setup() {
  const { setSession } = useApp();
  const [step, setStep] = useState(0);
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [regime, setRegime] = useState<TaxRegime>('no_responsable_iva');
  const [pin, setPin] = useState('');
  const [draft, setDraft] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);

  async function locate() {
    setError(null);
    if (!navigator.geolocation) {
      setError('Este celular no comparte la ubicación. Puedes seguir.');
      return;
    }
    setLocating(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 });
      });
      setLat(pos.coords.latitude);
      setLng(pos.coords.longitude);
    } catch {
      setError('No pude leer la ubicación. Puedes seguir sin ella.');
    } finally {
      setLocating(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const session = await setupStore({
        storeName,
        ownerName,
        phone,
        address,
        lat,
        lng,
        taxRegime: regime,
        pin,
        consent,
      });
      setSession(session.store, session.owner);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const titles = [
    '¿Cómo se llama tu tienda?',
    '¿Dónde queda?',
    '¿Cuál es tu régimen?',
    confirming ? 'Repite el PIN' : 'Crea un PIN',
    'Tus datos',
  ];

  return (
    <div className="setup">
      <header>
        <div className="step-dots" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <i key={index} className={index <= step ? 'on' : ''} />
          ))}
        </div>
        <p style={{ opacity: 0.85, marginTop: 14 }}>Paso {step + 1} de 5</p>
        <h1 style={{ marginTop: 6 }}>{titles[step]}</h1>
      </header>
      <div className="setup-card">
        {step === 0 && (
          <>
            <Field label="Nombre de la tienda" value={storeName} onChange={setStoreName} placeholder="Tienda Doña Carmen" testId="setup-name" autoFocus />
            <Field label="Tu nombre" value={ownerName} onChange={setOwnerName} placeholder="Carmen" testId="setup-owner" />
            <Button testId="setup-next" disabled={storeName.trim().length < 2 || ownerName.trim().length < 2} onClick={() => setStep(1)}>
              Seguir
            </Button>
          </>
        )}
        {step === 1 && (
          <>
            <Field label="Celular" value={phone} onChange={setPhone} placeholder="3001234567" inputMode="tel" testId="setup-phone" />
            <Field label="Dirección" value={address} onChange={setAddress} placeholder="Barrio, calle y casa" testId="setup-address" />
            <Button variant="ghost" testId="setup-gps" disabled={locating} onClick={() => void locate()}>
              {lat == null ? (locating ? 'Buscando…' : 'Guardar ubicación') : 'Ubicación lista'}
            </Button>
            <p className="muted">Sirve para saber que la tienda es real. Si no quieres, sigue.</p>
            {error && <Notice tone="warn">{error}</Notice>}
            <div className="btn-row">
              <Button variant="ghost" onClick={() => setStep(0)}>Atrás</Button>
              <Button testId="setup-place-next" onClick={() => { setError(null); setStep(2); }}>Seguir</Button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="stack">
              {REGIMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={regime === item.id ? 'choice on' : 'choice'}
                  data-testid={`setup-regime-${item.id}`}
                  onClick={() => setRegime(item.id)}
                >
                  <strong>{item.title}</strong>
                  <span className="muted">{item.help}</span>
                </button>
              ))}
            </div>
            <div className="btn-row">
              <Button variant="ghost" onClick={() => setStep(1)}>Atrás</Button>
              <Button testId="setup-regime-next" onClick={() => setStep(3)}>Seguir</Button>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <p>{confirming ? 'Escríbelo otra vez.' : 'Cuatro números para entrar. No los compartas.'}</p>
            <PinPad
              value={draft}
              onChange={setDraft}
              onFilled={(next) => {
                if (!confirming) {
                  setPin(next);
                  setDraft('');
                  setConfirming(true);
                  setError(null);
                  return;
                }
                if (next !== pin) {
                  setError('No coincide. Intenta de nuevo.');
                  setDraft('');
                  return;
                }
                setError(null);
                setStep(4);
              }}
            />
            {error && <Notice tone="bad">{error}</Notice>}
            <Button
              variant="ghost"
              onClick={() => {
                if (confirming) {
                  setConfirming(false);
                  setDraft('');
                  setPin('');
                } else setStep(2);
              }}
            >
              Atrás
            </Button>
          </>
        )}
        {step === 4 && (
          <>
            <label className="choice" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <input
                type="checkbox"
                checked={consent}
                data-testid="setup-consent"
                onChange={(event) => setConsent(event.target.checked)}
                style={{ width: 28, height: 28, marginTop: 2 }}
              />
              <span>
                Autorizo el tratamiento de mis datos (nombre, celular, dirección y ubicación) según la Ley 1581 de 2012, para llevar la tienda. Este texto es un borrador.
              </span>
            </label>
            <div className="btn-row">
              <Button variant="ghost" onClick={() => setLegal('privacy')}>Privacidad</Button>
              <Button variant="ghost" onClick={() => setLegal('terms')}>Términos</Button>
            </div>
            {error && <Notice tone="bad">{error}</Notice>}
            <Button testId="setup-finish" disabled={!consent || busy} onClick={() => void finish()}>
              {busy ? 'Guardando…' : 'Empezar a vender'}
            </Button>
            <Button variant="ghost" onClick={() => setStep(3)}>Atrás</Button>
          </>
        )}
      </div>
      {legal && (
        <div className="sheet-backdrop" onClick={() => setLegal(null)}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <LegalDoc kind={legal} />
            <Button onClick={() => setLegal(null)}>Cerrar</Button>
          </div>
        </div>
      )}
    </div>
  );
}
