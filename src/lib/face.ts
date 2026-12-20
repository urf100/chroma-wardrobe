/**
 * Gesichtserkennung mit MediaPipe Face Landmarker – läuft komplett im Browser.
 * Programm (WASM) und Modell liegen in der App selbst (public/mediapipe,
 * public/models); es wird kein fremder Server kontaktiert.
 */
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { Point } from '@/domain/face/sampling';

let instance: Promise<FaceLandmarker> | null = null;

function asset(path: string) {
  return new URL(path, document.baseURI).href;
}

export function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!instance) {
    instance = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(asset('mediapipe').replace(/\/$/, ''));
      return FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: asset('models/face_landmarker.task'), delegate: 'CPU' },
        runningMode: 'IMAGE',
        numFaces: 1,
      });
    })();
    instance.catch(() => (instance = null));
  }
  return instance;
}

/** Liefert die 478 Gesichtspunkte (normiert 0–1) oder null, wenn kein Gesicht gefunden wurde. */
export async function detectFace(source: HTMLCanvasElement): Promise<Point[] | null> {
  const lm = await getFaceLandmarker();
  const res = lm.detect(source);
  return res.faceLandmarks?.[0]?.map((p) => ({ x: p.x, y: p.y })) ?? null;
}
