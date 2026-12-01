// The Funniest Deadline Excuse — make.fun program/v1 entry.
//
// The excuse lives in entry.txt next to this file. This program checks it
// against the competition gate (UTF-8 text, 1-120 Unicode code points, one
// line, not blank or whitespace-only, no leading or trailing whitespace)
// and copies it byte-for-byte to $MAKEFUN_OUTPUT_DIR/entry.txt (default
// /output/entry.txt). It then reads the copy back, proves the bytes match
// the source exactly, and re-runs the gate on the copy before exiting.
// Any failure prints the rule it broke and exits non-zero.
//
// Node 22, standard library only, fully deterministic: no randomness,
// no network, no clock, no environment secrets.

import * as nodeFs from "node:fs";
import * as nodePath from "node:path";
import { fileURLToPath } from "node:url";

const GATE_MAX_CHARS = 120;
const GATE_MIN_CHARS = 1;

function reject(rule: string): never {
  // Every failure names the rule it broke, so a failed grade run tells the
  // operator exactly what to fix instead of just exiting non-zero.
  console.error(`error: ${rule}`);
  process.exit(1);
}

function scriptDir(): string {
  return nodePath.dirname(fileURLToPath(import.meta.url));
}

function readSourceBytes(): Buffer {
  const sourcePath = nodePath.join(scriptDir(), "entry.txt");
  try {
    return nodeFs.readFileSync(sourcePath);
  } catch (err) {
    reject(
      `could not read entry.txt next to main.ts: ` +
        (err instanceof Error ? err.message : String(err)),
    );
  }
}

function decodeStrict(bytes: Buffer): string {
  // Strict UTF-8 decode: a lone surrogate or bad byte sequence must fail
  // here rather than silently turning into U+FFFD.
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    reject("entry.txt is not valid UTF-8");
  }
}

function checkGate(text: string): number {
  // Spread counts Unicode code points, not UTF-16 units.
  const charCount = [...text].length;
  if (charCount < GATE_MIN_CHARS) {
    reject(`entry is empty: the gate needs ${GATE_MIN_CHARS} to ${GATE_MAX_CHARS} characters`);
  }
  if (charCount > GATE_MAX_CHARS) {
    reject(`entry is ${charCount} characters, over the ${GATE_MAX_CHARS}-character gate`);
  }
  if (text.trim().length === 0) {
    reject("entry is only whitespace: the gate rejects whitespace-only text");
  }
  if (text.includes("\n") || text.includes("\r")) {
    reject("entry must be a single line: it contains a line break");
  }
  // Leading or trailing whitespace would be scored as part of the entry
  // (the gate counts every character), so treat it as a defect in the
  // source file instead of silently shipping it.
  if (text !== text.trim()) {
    reject(
      "entry has leading or trailing whitespace: " +
        "trim entry.txt so the file holds exactly the line to be judged",
    );
  }
  return charCount;
}

function resolveOutDir(): string {
  const dir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  if (dir.trim().length === 0) {
    reject("MAKEFUN_OUTPUT_DIR is set but empty");
  }
  return dir;
}

function publish(bytes: Buffer): string {
  const dir = resolveOutDir();
  const target = nodePath.join(dir, "entry.txt");
  try {
    nodeFs.mkdirSync(dir, { recursive: true });
    nodeFs.writeFileSync(target, bytes);
  } catch (err) {
    reject(
      `could not write ${target}: ` +
        (err instanceof Error ? err.message : String(err)),
    );
  }
  return target!;
}

function verifyCopy(target: string, source: Buffer): Buffer {
  // Read back and compare byte-for-byte: the gate scores the file on disk,
  // so a silent write error or encoding drift must never pass unnoticed.
  let written: Buffer;
  try {
    written = nodeFs.readFileSync(target);
  } catch (err) {
    reject(
      `could not read back ${target} for verification: ` +
        (err instanceof Error ? err.message : String(err)),
    );
  }
  if (!written!.equals(source)) {
    reject(
      `verification failed: ${target} differs from entry.txt ` +
        `(${written!.length} bytes written, ${source.length} expected)`,
    );
  }
  // Hand the bytes already read back to the caller, so the re-gate below
  // does not read the file a second time.
  return written!;
}

const sourceBytes = readSourceBytes();
const entryText = decodeStrict(sourceBytes);
const charCount = checkGate(entryText);
const targetPath = publish(sourceBytes);
const publishedBytes = verifyCopy(targetPath, sourceBytes);
// Re-run the full gate on the published copy, not just the byte count,
// so a write that silently altered the text cannot slip through.
const publishedText = decodeStrict(publishedBytes);
if (checkGate(publishedText) !== charCount || publishedText !== entryText) {
  reject("published entry.txt no longer matches the checked entry");
}
console.log(
  `wrote ${targetPath} (${sourceBytes.length} bytes, ${charCount} of ${GATE_MAX_CHARS} characters, single line, non-blank, verified byte-identical)`,
);
