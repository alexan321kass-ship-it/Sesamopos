import { useEffect, useRef } from 'react';

interface BarcodeScannerOptions {
  onScan: (barcode: string) => void;
  minChars?: number;
  maxIntervalMs?: number; // Tiempo máximo entre caracteres transmitidos por la pistola (<80ms)
  enabled?: boolean;
  ignoreWhenDialogOpen?: boolean;
}

/**
 * Hook global que escucha las lecturas de una pistola de código de barras USB / Bluetooth.
 * Detecta ráfagas automáticas de caracteres rápidos seguidos de Enter, sin necesidad de que el cajero tenga el foco en un input.
 */
export const useBarcodeScanner = ({
  onScan,
  minChars = 3,
  maxIntervalMs = 80,
  enabled = true,
  ignoreWhenDialogOpen = false,
}: BarcodeScannerOptions) => {
  const bufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignorar teclas modificadoras
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      // Si hay un diálogo/modal abierto (ej. registrando un nuevo producto en Catálogo), permitir escaneo en el formulario sin redirigir
      if (ignoreWhenDialogOpen && document.querySelector('[role="dialog"]')) {
        bufferRef.current = '';
        return;
      }

      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      const now = Date.now();
      const timeDiff = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      if (e.key === 'Enter') {
        const code = bufferRef.current.trim();
        bufferRef.current = '';

        if (code.length >= minChars && timeDiff <= 250) {
          // Si proviene de una ráfaga rápida de la pistola, prevenimos la acción por defecto del Enter
          if (isInput) {
            e.preventDefault();
            e.stopPropagation();
          }
          onScanRef.current(code);
        }
        return;
      }

      // Solo acumular caracteres imprimibles simples (letras, números, guiones)
      if (e.key && e.key.length === 1) {
        // Si el tiempo transcurrido es mayor al umbral de la pistola, es escritura humana normal: reiniciamos el buffer
        if (timeDiff > maxIntervalMs) {
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [minChars, maxIntervalMs, enabled, ignoreWhenDialogOpen]);
};
