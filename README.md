# null-byte-lib

Scans byte buffers and strings for null bytes, control characters, and high bytes so you can tell binary files and encoding corruption apart from ordinary text.

## Usage

```js
import { scanBuffer, scanString, isBinary } from "null-byte-lib";

const result = scanBuffer(new Uint8Array([0x48, 0x69, 0x00, 0x21]));
console.log(result.clean);      // false
console.log(result.nullCount);  // 1
console.log(result.issues);     // [{ offset: 2, byte: 0, kind: "null" }]

isBinary(new Uint8Array([0x01]));            // true
isBinary(new TextEncoder().encode("plain")); // false

scanString("a\u0000b").nullCount; // 1
```

The exported names are `DEFAULT_OPTIONS`, `scanBuffer`, `scanString`, and `isBinary`.

## Why this exists

Deciding whether a file is text or binary is usually done with a full MIME sniff or a regex over the whole file. For the narrow case of spotting null bytes and control characters, both are heavier than needed and regexes over byte data are easy to get subtly wrong. This library does one byte-at-a-time classification with a 256-entry lookup table, which is predictable and fast, and it reports the exact offsets so you can point at the byte that caused the problem instead of just saying "binary".

The trade-off: it does not try to be a charset detector. A UTF-8 file with accented characters will be reported as containing high bytes unless you pass `allowHighBytes: true`. That is deliberate, because the library's stated job includes catching encoding corruption, and silently accepting every non-ASCII byte would hide exactly the cases you asked it to find.

## Options

All options are optional. Defaults are exposed as `DEFAULT_OPTIONS`.

- `allowNull` (default `false`) — treat `0x00` as acceptable.
- `allowWhitespaceControls` (default `true`) — treat tab (`0x09`), line feed (`0x0A`) and carriage return (`0x0D`) as acceptable.
- `allowHighBytes` (default `false`) — treat bytes `0x80`–`0xFF` as acceptable.

## The awkward edge

`scanString` encodes the string to UTF-8 before scanning, so a non-ASCII character becomes two or more high bytes and will be flagged under the default options. If you are scanning strings that you know are valid Unicode and you only care about null and control characters, pass `{ allowHighBytes: true }`. If you are scanning bytes read from disk, use `scanBuffer` directly so no decode step can hide corruption.
