import { ulid, decodeTime } from 'ulid';

/**
 * Generate a new ULID
 * @returns A new ULID string
 */
export function generateUlid(): string {
  return ulid();
}

/**
 * Check if a string is a valid ULID
 * @param id The string to check
 * @returns True if the string is a valid ULID
 */
export function isValidUlid(id: string): boolean {
  // ULID is a 26-character string containing only uppercase letters and numbers
  return /^[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{26}$/i.test(id);
}

/**
 * Get the timestamp from a ULID
 * @param id The ULID string
 * @returns The timestamp in milliseconds since the epoch
 */
export function getTimestampFromUlid(id: string): number {
  if (!isValidUlid(id)) {
    throw new Error('Invalid ULID');
  }
  
  return decodeTime(id);
}

/**
 * Compare two ULIDs based on their timestamps
 * @param a First ULID
 * @param b Second ULID
 * @returns Negative if a is older than b, positive if a is newer than b, 0 if they have the same timestamp
 */
export function compareUlids(a: string, b: string): number {
  return getTimestampFromUlid(a) - getTimestampFromUlid(b);
}

/**
 * Check if a ULID was created before a given timestamp
 * @param id The ULID to check
 * @param timestamp The timestamp to compare against (in milliseconds since epoch)
 * @returns True if the ULID was created before the timestamp
 */
export function isUlidOlderThan(id: string, timestamp: number): boolean {
  return getTimestampFromUlid(id) < timestamp;
}

/**
 * Check if a ULID was created after a given timestamp
 * @param id The ULID to check
 * @param timestamp The timestamp to compare against (in milliseconds since epoch)
 * @returns True if the ULID was created after the timestamp
 */
export function isUlidNewerThan(id: string, timestamp: number): boolean {
  return getTimestampFromUlid(id) > timestamp;
}

/**
 * Generate a ULID with a specific timestamp
 * @param timestamp The timestamp to use (in milliseconds since epoch)
 * @returns A ULID with the specified timestamp
 */
export function generateUlidWithTimestamp(timestamp: number): string {
  return ulid(timestamp);
}

/**
 * Get the age of a ULID in milliseconds
 * @param id The ULID to check
 * @returns The age in milliseconds
 */
export function getUlidAge(id: string): number {
  return Date.now() - getTimestampFromUlid(id);
} 