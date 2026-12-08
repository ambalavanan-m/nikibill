import type { api } from '../preload/index';

declare global {
  interface Window {
    nikibill: typeof api;
  }
}
