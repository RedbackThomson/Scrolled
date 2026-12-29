import { useEffect } from 'react';

/**
 * Stops the browser from opening a file dropped outside every drop zone,
 * which would leave the page and lose unsaved work.
 */
export function useFileDropGuard() {
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => {
      if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
      e.preventDefault();
      const inZone = e.target instanceof Element && e.target.closest('[data-dropzone]');
      if (!inZone && e.dataTransfer) e.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, []);
}
