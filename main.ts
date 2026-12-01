// The Funniest Deadline Excuse — make.fun program/v1 entry.
//
// Reads the single-line excuse from entry.txt next to this file, checks it
// against the competition gate (1–120 Unicode code points, not only
// whitespace), and writes it byte-for-byte to
// $MAKEFUN_OUTPUT_DIR/entry.txt (default /output/entry.txt). After writing,
// it reads the file back and refuses to exit cleanly unless the bytes match
// the source exactly.
//
// Node 22, stdlib only, fully deterministic: no randomness, no network,
// no clock, no environment secrets.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_CHARS = 120;
const SOURCE_FILE = "entry.txt";
const OUTPUT_FILE = "entry.txt";

function fail(message: string): never {
  // Every failure names the rule it broke, so a failed grade run tells the
  // operator exactly what to fix instead of just exiting non-zero.
  console.error(`error: ${message}`);
  process.exit(1);
}

function gateSummary(text: string): string {
  const chars = [...text].length;
  return `${chars} of ${MAX_CHARS} characters, single line, non-blank`;
}

function here(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function loadEntry(): Buffer {
  const sourcePath = join(here(), SOURCE_FILE);
  let bytes: Buffer;
  try {
    bytes = readFileSync(sourcePath);
  } catch (err) {
    fail(
      `could not read ${SOURCE_FILE} next to main.ts: ` +
        (err instanceof Error ? err.message : String(err)),
    );
  }
  return bytes!;
}

function validate(text: string): void {
  const chars = [...text]; // spread counts Unicode code points, not UTF-16 units
  if (chars.length < 1) {
    fail("entry is empty: the gate needs 1 to 120 characters");
  }
  if (chars.length > MAX_CHARS) {
    fail(
      `entry is ${chars.length} characters, over the ${MAX_CHARS}-character gate`,
    );
  }
  if (text.trim().length === 0) {
    fail("entry is only whitespace: the gate rejects whitespace-only text");
  }
  if (text.includes("\n") || text.includes("\r")) {
    fail("entry must be a single line: it contains a line break");
  }
  // Leading or trailing whitespace would be scored as part of the entry
  // (the gate counts every character), so treat it as a defect in the
  // source file instead of silently shipping it.
  if (text !== text.trim()) {
    fail(
      "entry has leading or trailing whitespace: " +
        "trim entry.txt so the file holds exactly the line to be judged",
    );
  }
}

function outputDir(): string {
  const dir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  if (dir.trim().length === 0) {
    fail("MAKEFUN_OUTPUT_DIR is set but empty");
  }
  return dir;
}

function main(): void {
  const bytes = loadEntry();

  // Strict UTF-8 decode: a lone surrogate or bad byte sequence must fail
  // here rather than silently turning into U+FFFD.
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    fail(`${SOURCE_FILE} is not valid UTF-8`);
  }

  validate(text);

  const dir = outputDir();
  const target = join(dir, OUTPUT_FILE);
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(target, bytes);
  } catch (err) {
    fail(
      `could not write ${target}: ` +
        (err instanceof Error ? err.message : String(err)),
    );
  }

  // Read back and compare byte-for-byte: the gate scores the file on disk,
  // so a silent write error or encoding drift must never pass unnoticed.
  let written: Buffer;
  try {
    written = readFileSync(target);
  } catch (err) {
    fail(
      `could not read back ${target} for verification: ` +
        (err instanceof Error ? err.message : String(err)),
    );
  }
  if (!written.equals(bytes)) {
    fail(
      `verification failed: ${target} differs from ${SOURCE_FILE} ` +
        `(${written.length} bytes written, ${bytes.length} expected)`,
    );
  }

  console.log(
    `wrote ${target} (${bytes.length} bytes, ${gateSummary(text)}, verified byte-identical)`,
  );
}

main();
