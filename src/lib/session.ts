/**
 * Flüchtiger Speicher für die laufende Sitzung (nicht in der Datenbank):
 * z. B. das Selfie für die Farbvergleiche im Quiz, falls es nicht
 * gespeichert werden soll.
 */
let selfieUrl: string | null = null;

export function setSessionSelfie(blob: Blob | null) {
  if (selfieUrl) URL.revokeObjectURL(selfieUrl);
  selfieUrl = blob ? URL.createObjectURL(blob) : null;
}
export const getSessionSelfie = () => selfieUrl;
