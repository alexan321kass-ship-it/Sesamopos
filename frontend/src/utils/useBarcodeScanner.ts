import { useEffect, useRef } from 'react';

interface BarcodeScannerOptions {
  onScan: (barcode: string) => void;
  minChars?: number;
  maxIntervalMs?: number; // Tiempo máximo entre caracteres transmitidos por la pistola
  enabled?: boolean;
  ignoreDialogInputs?: boolean;
}

/**
 * Hook global que escucha las lecturas de una pistola de código de barras USB / Bluetooth.
 * Detecta ráfagas automáticas de caracteres rápidos seguidos de Enter, sin necesidad de que el cajero tenga el foco en un input.
 */
export const useBarcodeScanner = ({
  onScan,
  minChars = 3,
  maxIntervalMs = 100,
  enabled = true,
  ignoreDialogInputs = true,
}: BarcodeScannerOptions) => {
  const bufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);
  const suppressEnterKeyUpRef = useRef<boolean>(false);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignorar combinaciones con Ctrl, Alt o Meta
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const target = e.target as HTMLElement | null;
      const isInput = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      );

      // Si el usuario está escribiendo o escaneando DENTRO de un campo de un modal abierto
      // (ej. campo "Código SKU / Barras" al crear o editar un producto), dejamos que escriba ahí sin interceptar
      if (ignoreDialogInputs && isInput && target?.closest('.MuiDialog-root')) {
        bufferRef.current = '';
        return;
      }

      const now = Date.now();
      const timeDiff = now - lastKeyTimeRef.current;

      if (e.key === 'Enter' || e.code === 'NumpadEnter' || e.keyCode === 13) {
        const code = bufferRef.current.trim();
        bufferRef.current = '';

        // Solo despachar si la ráfaga ocurrió recientemente (< 2 segundos) y cumple longitud mínima
        if (code.length >= minChars && timeDiff <= 2000) {
          // SIEMPRE bloquear la propagación del Enter de la pistola para que NO haga clic
          // accidental en botones enfocados del menú lateral (ListItemButton) que devuelvan la pantalla atrás
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') {
            e.stopImmediatePropagation();
          }
          suppressEnterKeyUpRef.current = true;

          if (!isInput && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }

          onScanRef.current(code);
        }
        return;
      }

      // Ignorar teclas modificadoras como Shift o CapsLock sin alterar el tiempo entre caracteres reales
      if (!e.key || e.key.length !== 1) {
        return;
      }

      lastKeyTimeRef.current = now;

      // Si el tiempo transcurrido es mayor al umbral de la pistola, es escritura humana normal: reiniciamos el buffer
      if (timeDiff > maxIntervalMs) {
        bufferRef.current = e.key;
      } else {
        bufferRef.current += e.key;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (suppressEnterKeyUpRef.current && (e.key === 'Enter' || e.code === 'NumpadEnter' || e.keyCode === 13)) {
        suppressEnterKeyUpRef.current = false;
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') {
          e.stopImmediatePropagation();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
    };
  }, [minChars, maxIntervalMs, enabled, ignoreDialogInputs]);
};
