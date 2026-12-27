// The disposable SQL column limits UTF-8 bytes. JSON escaping can make the
// transport body larger than the save itself. Neither is browser storage quota.
export const MAX_REQUEST_BYTES = 3 * 1024 * 1024;
export const MAX_SAVE_BYTES = 2 * 1024 * 1024;
export const bytes = (text: string) => new TextEncoder().encode(text).length;
export class OversizedSave extends Error {}
