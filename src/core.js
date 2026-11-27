"use strict";

/**
 * Null byte and control character scanner.
 *
 * WHY a hand-rolled table instead of a regex: a regex over every byte of a
 * large file is slower than a typed-array loop, and the C0 control range has
 * holes (tab, newline, carriage return) that are legal in text. Keeping the
 * classification in one small `Uint8Array` makes the hot path a single lookup.
 */

export const DEFAULT_OPTIONS = Object.freeze({
  // A NUL byte is the strongest possible binary signal, so it always counts.
  allowNull: false,
  // Tab (0x09), LF (0x0A) and CR (0x0D) are normal in text files.
  allowWhitespaceControls: true,
  // Bytes 0x80-0xFF are not valid in ASCII text; flag them by default because
  // the stated purpose is detecting encoding corruption as well as binary.
  allowHighBytes: false,
});

/**
 * Classification table for every possible byte value.
 *
 * Values:
 *   0 = ordinary printable ASCII (0x20-0x7E)
 *   1 = control character (0x00-0x1F and 0x7F)
 *   2 = high byte (0x80-0xFF)
 */
const CLASS = (() => {
  const table = new Uint8Array(256);
  for (let b = 0; b < 0x20; b += 1) table[b] = 1;
  table[0x7f] = 1;
  for (let b = 0x80; b < 0x100; b += 1) table[b] = 2;
  return table;
})();

function normalizeOptions(options) {
  const opts = options == null ? {} : options;
  return {
    allowNull:
      opts.allowNull === undefined
        ? DEFAULT_OPTIONS.allowNull
        : Boolean(opts.allowNull),
    allowWhitespaceControls:
      opts.allowWhitespaceControls === undefined
        ? DEFAULT_OPTIONS.allowWhitespaceControls
        : Boolean(opts.allowWhitespaceControls),
    allowHighBytes:
      opts.allowHighBytes === undefined
        ? DEFAULT_OPTIONS.allowHighBytes
        : Boolean(opts.allowHighBytes),
  };
}

function isAllowedWhitespaceControl(b) {
  return b === 0x09 || b === 0x0a || b === 0x0d;
}

/**
 * Scan a byte buffer for null bytes and control characters.
 *
 * @param {Uint8Array|ArrayBuffer|Buffer} input bytes to inspect
 * @param {object} [options] see DEFAULT_OPTIONS
 * @returns {{clean: boolean, nullCount: number, controlCount: number, highByteCount: number, issues: Array<{offset: number, byte: number, kind: string}>}}
 *   `clean` is true only when every category is empty; `issues` is ordered by offset.
 */
export function scanBuffer(input, options) {
  const opts = normalizeOptions(options);

  let bytes;
  if (input instanceof Uint8Array) {
    bytes = input;
  } else if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("scanBuffer expects a Uint8Array, ArrayBuffer or Buffer");
  }

  let nullCount = 0;
  let controlCount = 0;
  let highByteCount = 0;
  const issues = [];

  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    const cls = CLASS[b];

    if (cls === 0) continue;

    if (cls === 2) {
      if (!opts.allowHighBytes) {
        highByteCount += 1;
        issues.push({ offset: i, byte: b, kind: "high-byte" });
      }
      continue;
    }

    // cls === 1: control character.
    if (b === 0x00) {
      if (!opts.allowNull) {
        nullCount += 1;
        issues.push({ offset: i, byte: b, kind: "null" });
      }
      continue;
    }

    if (opts.allowWhitespaceControls && isAllowedWhitespaceControl(b)) {
      continue;
    }

    controlCount += 1;
    issues.push({ offset: i, byte: b, kind: "control" });
  }

  return {
    clean: nullCount === 0 && controlCount === 0 && highByteCount === 0,
    nullCount,
    controlCount,
    highByteCount,
    issues,
  };
}

/**
 * Scan a JavaScript string by encoding it to UTF-8 first.
 *
 * WHY encode rather than inspect code units: callers usually have bytes on
 * disk and decode them for display; scanning the original bytes catches
 * corruption that a lossy decode would hide. Encoding a string is the closest
 * faithful representation of what would have been written.
 *
 * @param {string} text
 * @param {object} [options]
 * @returns {ReturnType<typeof scanBuffer>}
 */
export function scanString(text, options) {
  if (typeof text !== "string") {
    throw new TypeError("scanString expects a string");
  }
  return scanBuffer(new TextEncoder().encode(text), options);
}

/**
 * Convenience predicate: does this buffer look binary?
 *
 * A buffer is binary when a scan under the given options finds any issue.
 * This is deliberately the same rule as `!scanBuffer(...).clean` so there is
 * only one definition of "binary" in the library.
 *
 * @param {Uint8Array|ArrayBuffer|Buffer} input
 * @param {object} [options]
 * @returns {boolean}
 */
export function isBinary(input, options) {
  return !scanBuffer(input, options).clean;
}
