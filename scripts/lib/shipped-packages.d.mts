/** Types for scripts/lib/shipped-packages.mjs (used by the unit tests). */
export interface ShippedPackage {
  name: string;
  path: string;
  version: string;
  license: string;
}
export function importedPackages(dir: string, found?: Set<string>): Set<string>;
export function shippedPackages(
  root: string,
  options?: { optional?: boolean; types?: boolean },
): ShippedPackage[];
export const ALLOWED_LICENSES: Set<string>;
export function licenseAllowed(expression: string): boolean;
