// News-image entry for Sunday 6 December 2026.
//
// The image in this folder is the entry: a 1024x1024 front page, "THE WORLD
// IN ONE DAY", dated SUNDAY, 6 DECEMBER 2026. Its six stories, each
// verified against at least two independent sources on the day:
//   LEAD      Fort Hood gunman executed by firing squad; first US military
//             execution since 1961, first by firing squad since 1945
//   MIDDLE EAST  Saudi coalition hits back as Houthis threaten Riyadh
//   SOUTH ASIA  Eight hostages killed as Pakistan mine siege ends
//   UKRAINE   MI6 chief: 600,000 Russian troops killed in Ukraine
//   CHINA     Tunnel fire kills 26 in Fujian
//   STRAIT OF HORMUZ  Iran blames US friendly fire for downed F-16
//
// This program places a copy of the image at /output/entry.png, where the
// grader reads it. Run it locally with a stand-in output folder:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const srcPath = new URL("./entry.png", import.meta.url);
const dstPath = join(outDir, "entry.png");

mkdirSync(outDir, { recursive: true });
copyFileSync(srcPath, dstPath);

// A copy that silently truncated or corrupted would still pass a header-only
// check, so prove the copy is byte-identical to the source before gating it.
const srcBytes = readFileSync(srcPath);
const dstBytes = readFileSync(dstPath);
if (!srcBytes.equals(dstBytes)) {
  console.error(
    `entry.png copy differs from the source (${dstBytes.length} bytes copied, ${srcBytes.length} expected)`
  );
  process.exit(1);
}

// The gate only accepts a whole PNG of at most 1 MiB and 1024x1024, so check
// the copy here and stop loudly instead of handing the grader a bad file.
checkEntry(dstPath);

// A PNG's width and height sit in its IHDR chunk: 8 signature bytes, then a
// 4-byte length and the 4-byte "IHDR" type, then width and height, big-endian.
// Check the signature too, so a misnamed file cannot slip through as a PNG.
function checkEntry(path: string): void {
  const bytes = statSync(path).size;
  if (bytes > 1048576) {
    console.error(`entry.png is ${bytes} bytes, over the 1048576-byte cap`);
    process.exit(1);
  }
  const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const head = readFileSync(path).subarray(0, 24);
  if (head.length < 24 || !PNG_SIGNATURE.every((b, i) => head[i] === b)) {
    console.error("entry.png does not start with the PNG signature");
    process.exit(1);
  }
  if (head.readUInt32BE(12) !== 0x49484452) {
    console.error("entry.png is not a PNG file");
    process.exit(1);
  }
  const width = head.readUInt32BE(16);
  const height = head.readUInt32BE(20);
  if (width !== 1024 || height !== 1024) {
    console.error(`entry.png is ${width}x${height}, must be exactly 1024x1024`);
    process.exit(1);
  }
  // A truncated PNG still carries a valid IHDR, so also require the 12-byte
  // IEND trailer chunk at the end of the file: zero length, type "IEND",
  // CRC 0xAE426082.
  const tail = readFileSync(path).subarray(-12);
  const IEND = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  if (tail.length < 12 || !IEND.every((b, i) => tail[i] === b)) {
    console.error("entry.png is truncated: missing the IEND trailer chunk");
    process.exit(1);
  }
  console.log(`entry.png OK: ${width}x${height}, ${bytes} bytes`);
}
