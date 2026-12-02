import { useEffect, useRef, useState } from 'react';
import { Back, Button, Field } from './components';
import { PENDING_BARCODE } from './labels';
import { goBack, type Route } from './router';

export function ScannerScreen({ go }: { go: (route: Route) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const handled = useRef(false);
  const [manual, setManual] = useState('');
  const [error, setError] = useState<string | null>(null);

  function finish(code: string) {
    const trimmed = code.trim();
    if (!trimmed || handled.current) return;
    handled.current = true;
    sessionStorage.setItem(PENDING_BARCODE, trimmed);
    goBack({ name: 'pos' }, go);
  }

  useEffect(() => {
    const video = videoRef.current;
    let stopped = false;
    let stream: MediaStream | null = null;
    let frame = 0;
    let controls: { stop: () => void } | null = null;

    async function start() {
      if (!video) return;
      try {
        if ('BarcodeDetector' in window) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
          if (stopped) return;
          video.srcObject = stream;
          await video.play();
          const detector = new BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'],
          });
          const tick = async () => {
            if (stopped) return;
            try {
              const codes = await detector.detect(video);
              if (codes[0]?.rawValue) {
                finish(codes[0].rawValue);
                return;
              }
            } catch {
              /* keep trying */
            }
            frame = window.requestAnimationFrame(() => void tick());
          };
          void tick();
          return;
        }
        const lib = await import('@zxing/browser');
        const reader = new lib.BrowserMultiFormatReader();
        controls = await reader.decodeFromVideoDevice(undefined, video, (result) => {
          if (result) finish(result.getText());
        });
      } catch {
        if (!stopped) setError('No pude abrir la cámara. Escribe el código.');
      }
    }

    void start();
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div>
      <Back title="Código" onBack={() => goBack({ name: 'pos' }, go)} />
      <div className="video-wrap">
        <video ref={videoRef} muted playsInline />
      </div>
      {error && <p className="muted">{error}</p>}
      <div className="stack">
        <Field label="O escríbelo" value={manual} onChange={setManual} inputMode="numeric" testId="scan-manual" />
        <Button testId="scan-go" disabled={!manual.trim()} onClick={() => finish(manual)}>
          Buscar código
        </Button>
      </div>
    </div>
  );
}
