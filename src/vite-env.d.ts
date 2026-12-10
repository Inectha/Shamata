/// <reference types="vite/client" />
import type { ShamataElectronAPI } from './types/chess';

declare global {
  interface Window {
    shamata?: ShamataElectronAPI;
  }
}
