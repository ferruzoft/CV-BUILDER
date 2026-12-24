/** Types of `release-check.mjs` for the unit tests (ADR 0035). */
export const FUSE_SENTINEL: string;
export const FUSE_NAMES: string[];
export const ALWAYS_OFF: string[];
export const RELEASE_MARKER: string;
export const TEST_MARKER: string;
export interface Fuse {
  name: string;
  state: 'on' | 'off' | 'removed' | 'unknown';
}
export function readFuseWire(binary: Uint8Array): Fuse[];
export function configuredFuses(yml: string): Record<string, boolean>;
export function fuseProblems(wire: Fuse[], configured: Record<string, boolean>): string[];
export function bundleProblems(asar: Uint8Array): string[];
export const OLDEST_NSIS: string;
export function configuredNsis(yml: string): string;
export function installerProblems(exe: Uint8Array): string[];
export function unknownFuses(wire: Fuse[], configured: Record<string, boolean>): string[];
