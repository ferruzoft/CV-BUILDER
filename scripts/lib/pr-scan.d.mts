/** Types of `pr-scan.mjs` for the unit tests (ADR 0034). */
export type Severity = 'high' | 'medium' | 'low';
export interface Flag {
  rule: string;
  severity: Severity;
  file: string;
  line: number | null;
  text: string;
  why: string;
}
export interface ScanResult {
  flags: Flag[];
  files: { path: string; status: string }[];
}
export function scanDiff(diff: string): ScanResult;
export function formatReport(result: ScanResult, range: string): string;
export function parseArgs(argv: string[]): { range: string; strict: boolean; out: string | undefined };
