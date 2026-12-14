'use client';

// ==============================================================================
// components/qr/QrScanner.tsx — Lecture d'un code QR avec la caméra
// ------------------------------------------------------------------------------
// Utilise le lecteur intégré au navigateur (BarcodeDetector, présent sur Chrome
// Android). Rien n'est envoyé : l'image reste sur le téléphone. Si le navigateur
// n'a pas de lecteur, ou si la caméra est refusée, on tape le numéro à la main.
// ==============================================================================

import { useEffect, useRef, useState, type FormEvent } from 'react';

interface DetectedCode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedCode[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

function getDetectorCtor(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  return ((window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector ?? null);
}

export function QrScanner({ onResult, label = 'Scanner un code QR' }: { onResult: (text: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const canScan = getDetectorCtor() !== null;

  function stop() {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  useEffect(() => stop, []);

  useEffect(() => {
    if (!open || !canScan) return;
    const Ctor = getDetectorCtor();
    if (!Ctor) return;
    let cancelled = false;
    const detector = new Ctor({ formats: ['qr_code'] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        timerRef.current = window.setInterval(async () => {
          try {
            const codes = await detector.detect(video);
            if (codes[0]?.rawValue) {
              stop();
              setOpen(false);
              onResult(codes[0].rawValue);
            }
          } catch {
            // image pas encore prête : on réessaie au tour suivant
          }
        }, 300);
      })
      .catch(() => setError('Caméra indisponible ou refusée. Tapez le numéro de commande ci-dessous.'));
    return () => {
      cancelled = true;
      stop();
    };
  }, [open, canScan, onResult]);

  function submitManual(e: FormEvent) {
    e.preventDefault();
    if (manual.trim()) {
      onResult(manual.trim());
      setManual('');
      setOpen(false);
    }
  }

  return (
    <div className="qr-scanner">
      <button
        type="button"
        className="btn btn-primary"
        aria-expanded={open}
        onClick={() => {
          setError(null);
          setOpen((v) => !v);
        }}
      >
        {open ? 'Fermer' : label}
      </button>
      {open && (
        <div className="qr-scanner-body">
          {canScan && !error && (
            <video ref={videoRef} className="qr-video" muted playsInline aria-label="Image de la caméra" />
          )}
          {!canScan && (
            <p className="hint">Ce navigateur ne lit pas les codes QR. Tapez le numéro de commande.</p>
          )}
          {error && <p className="field-error" role="alert">{error}</p>}
          <form className="qr-manual" onSubmit={submitManual}>
            <label className="field">
              <span>Ou numéro de commande</span>
              <input value={manual} onChange={(e) => setManual(e.target.value)} autoCapitalize="characters" />
            </label>
            <button type="submit" className="btn btn-ghost">Vérifier</button>
          </form>
        </div>
      )}
    </div>
  );
}
