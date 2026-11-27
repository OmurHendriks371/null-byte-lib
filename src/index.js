"use strict";

/**
 * Public entry point for null-byte-lib.
 *
 * Re-exports the scanner API from core.js so consumers can import from a
 * single stable module path.
 */

export {
  DEFAULT_OPTIONS,
  scanBuffer,
  scanString,
  isBinary,
} from "./core.js";
