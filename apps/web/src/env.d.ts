/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

interface ImportMetaEnv {
  /** API origin in production, e.g. https://api.sawline.dev. Empty in dev (Vite proxies /api). */
  readonly VITE_API_URL?: string;
}

/** Shape Detection API (Chrome/Edge/Android). Not in lib.dom yet. */
interface DetectedBarcode { rawValue: string }
declare class BarcodeDetector {
  constructor(options?: { formats: string[] });
  static getSupportedFormats(): Promise<string[]>;
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
