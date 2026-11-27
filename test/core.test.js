"use strict";

import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_OPTIONS,
  scanBuffer,
  scanString,
  isBinary,
} from "../src/index.js";

function bytes(...values) {
  return Uint8Array.from(values);
}

test("clean ASCII text reports no issues", () => {
  const result = scanBuffer(bytes(0x48, 0x65, 0x6c, 0x6c, 0x6f));
  assert.equal(result.clean, true);
  assert.equal(result.nullCount, 0);
  assert.equal(result.controlCount, 0);
  assert.equal(result.highByteCount, 0);
  assert.deepEqual(result.issues, []);
});

test("empty buffer is clean", () => {
  const result = scanBuffer(new Uint8Array(0));
  assert.equal(result.clean, true);
  assert.deepEqual(result.issues, []);
});

test("null bytes are counted and located", () => {
  const result = scanBuffer(bytes(0x41, 0x00, 0x42, 0x00));
  assert.equal(result.clean, false);
  assert.equal(result.nullCount, 2);
  assert.deepEqual(result.issues, [
    { offset: 1, byte: 0x00, kind: "null" },
    { offset: 3, byte: 0x00, kind: "null" },
  ]);
});

test("whitespace controls are allowed by default", () => {
  const result = scanBuffer(bytes(0x61, 0x09, 0x0a, 0x0d, 0x62));
  assert.equal(result.clean, true);
  assert.equal(result.controlCount, 0);
});

test("non-whitespace controls are flagged by default", () => {
  const result = scanBuffer(bytes(0x61, 0x01, 0x62));
  assert.equal(result.clean, false);
  assert.equal(result.controlCount, 1);
  assert.deepEqual(result.issues, [{ offset: 1, byte: 0x01, kind: "control" }]);
});

test("allowWhitespaceControls false flags tab, LF and CR", () => {
  const result = scanBuffer(bytes(0x09, 0x0a, 0x0d), {
    allowWhitespaceControls: false,
  });
  assert.equal(result.controlCount, 3);
  assert.deepEqual(
    result.issues.map((i) => i.kind),
    ["control", "control", "control"],
  );
});

test("DEL (0x7F) is a control character", () => {
  const result = scanBuffer(bytes(0x7f));
  assert.equal(result.controlCount, 1);
  assert.deepEqual(result.issues, [{ offset: 0, byte: 0x7f, kind: "control" }]);
});

test("high bytes are flagged by default", () => {
  const result = scanBuffer(bytes(0x61, 0xff));
  assert.equal(result.clean, false);
  assert.equal(result.highByteCount, 1);
  assert.deepEqual(result.issues, [
    { offset: 1, byte: 0xff, kind: "high-byte" },
  ]);
});

test("allowHighBytes true suppresses high-byte issues", () => {
  const result = scanBuffer(bytes(0x61, 0xc3, 0xa9), { allowHighBytes: true });
  assert.equal(result.clean, true);
  assert.equal(result.highByteCount, 0);
  assert.deepEqual(result.issues, []);
});

test("allowNull true suppresses null issues", () => {
  const result = scanBuffer(bytes(0x00, 0x41), { allowNull: true });
  assert.equal(result.clean, true);
  assert.equal(result.nullCount, 0);
  assert.deepEqual(result.issues, []);
});

test("issues are ordered by offset across categories", () => {
  const result = scanBuffer(bytes(0x00, 0x41, 0x01, 0xff));
  assert.deepEqual(
    result.issues.map((i) => i.offset),
    [0, 2, 3],
  );
  assert.deepEqual(
    result.issues.map((i) => i.kind),
    ["null", "control", "high-byte"],
  );
});

test("scanBuffer accepts an ArrayBuffer", () => {
  const buf = new ArrayBuffer(2);
  const view = new Uint8Array(buf);
  view[0] = 0x41;
  view[1] = 0x00;
  const result = scanBuffer(buf);
  assert.equal(result.nullCount, 1);
});

test("scanBuffer accepts a typed-array view with a byte offset", () => {
  const backing = new Uint8Array([0x00, 0x41, 0x42]);
  const view = backing.subarray(1);
  const result = scanBuffer(view);
  assert.equal(result.clean, true);
  assert.equal(result.issues.length, 0);
});

test("scanBuffer rejects non-binary input", () => {
  assert.throws(() => scanBuffer("hello"), TypeError);
  assert.throws(() => scanBuffer(null), TypeError);
});

test("scanString encodes to UTF-8 and finds a null", () => {
  const result = scanString("a\u0000b");
  assert.equal(result.nullCount, 1);
  assert.deepEqual(result.issues, [{ offset: 1, byte: 0x00, kind: "null" }]);
});

test("scanString flags non-ASCII characters as high bytes", () => {
  const result = scanString("\u00e9");
  assert.equal(result.highByteCount, 2);
  assert.equal(result.clean, false);
});

test("scanString rejects non-string input", () => {
  assert.throws(() => scanString(42), TypeError);
});

test("isBinary mirrors clean", () => {
  assert.equal(isBinary(bytes(0x41, 0x42)), false);
  assert.equal(isBinary(bytes(0x41, 0x00)), true);
  assert.equal(isBinary(bytes(0x00), { allowNull: true }), false);
});

test("DEFAULT_OPTIONS is frozen and matches documented defaults", () => {
  assert.equal(Object.isFrozen(DEFAULT_OPTIONS), true);
  assert.equal(DEFAULT_OPTIONS.allowNull, false);
  assert.equal(DEFAULT_OPTIONS.allowWhitespaceControls, true);
  assert.equal(DEFAULT_OPTIONS.allowHighBytes, false);
});
