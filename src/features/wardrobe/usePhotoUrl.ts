import { useEffect, useMemo } from 'react';

/** Objekt-URL für ein gespeichertes Foto (wird beim Verlassen freigegeben). */
export function usePhotoUrl(blob: Blob | undefined | null) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}
