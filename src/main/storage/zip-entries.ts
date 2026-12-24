/**
 * Number of entries an archive declares in its end-of-central-directory record, read from its last bytes (65535
 * for Zip64, which a project zip never needs); null when there is no such record. Lets an archive of 100 000 empty entries be refused before
 * the zip library parses its whole directory (SA-20261223-19).
 */
export function zipEntryCount(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lowest = Math.max(0, bytes.length - 22 - 0xffff);
  for (let at = bytes.length - 22; at >= lowest; at--) {
    if (view.getUint32(at, true) === 0x06054b50) {
      // 0xffff also marks Zip64; either way more than a project zip may hold (found in review).
      return view.getUint16(at + 10, true);
    }
  }
  return null;
}
