import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

// News-image entry runner: copies the finished poster into the
// Make.Fun output directory and proves the copy is intact and valid.

const SOURCE_NAME = "entry.png";
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;
const MAX_BYTES = 1048576; // 1 MiB
const IEND_CRC = 0xae426082;

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function readUnsigned32BE(buffer: Buffer, offset: number): number {
  return buffer.readUInt32BE(offset);
}

// Standard CRC-32/IEEE (polynomial 0xedb88320), table generated at runtime.
function crc32(buffer: Buffer): number {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const scriptDir = resolve(import.meta.dirname ?? ".");
const sourcePath = join(scriptDir, SOURCE_NAME);

if (!existsSync(sourcePath)) {
  fail(`source image not found: ${sourcePath}`);
}

const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outputDir, { recursive: true });

const destinationPath = join(outputDir, SOURCE_NAME);

try {
  copyFileSync(sourcePath, destinationPath);
} catch (error) {
  fail(`could not copy ${SOURCE_NAME} to ${destinationPath}: ${error}`);
}

const original = readFileSync(sourcePath);
const delivered = readFileSync(destinationPath);

if (!original.equals(delivered)) {
  fail("copied file differs from the source image");
}

// --- PNG validation of the delivered copy ---

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

if (delivered.length < PNG_MAGIC.length + 25) {
  fail("file is too small to be a valid PNG");
}

if (!delivered.subarray(0, 8).equals(PNG_MAGIC)) {
  fail("missing PNG signature bytes");
}

const firstChunkLength = readUnsigned32BE(delivered, 8);
const firstChunkType = delivered.subarray(12, 16).toString("ascii");

if (firstChunkLength !== 13 || firstChunkType !== "IHDR") {
  fail("first chunk is not a 13-byte IHDR chunk");
}

// IHDR CRC covers the chunk type plus data (bytes 12..28);
// the stored CRC is the next 4 bytes (29..32).
const ihdrCrc = crc32(delivered.subarray(12, 29));
const storedIhdrCrc = readUnsigned32BE(delivered, 29);

if (ihdrCrc !== storedIhdrCrc) {
  fail("IHDR chunk CRC mismatch: header data is corrupted");
}

const width = readUnsigned32BE(delivered, 16);
const height = readUnsigned32BE(delivered, 20);

if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
  fail(`unexpected dimensions ${width}x${height}, expected ${EXPECTED_WIDTH}x${EXPECTED_HEIGHT}`);
}

const fileSize = statSync(destinationPath).size;

if (fileSize > MAX_BYTES) {
  fail(`file size ${fileSize} bytes exceeds the ${MAX_BYTES} byte limit`);
}

const trailer = delivered.subarray(delivered.length - 12);
const trailerLength = readUnsigned32BE(trailer, 0);
const trailerType = trailer.subarray(4, 8).toString("ascii");
const trailerCrc = readUnsigned32BE(trailer, 8);

if (trailerLength !== 0 || trailerType !== "IEND" || trailerCrc !== IEND_CRC) {
  fail("missing or malformed IEND trailer chunk");
}

console.log(`OK: ${SOURCE_NAME} ${width}x${height}, ${fileSize} bytes written to ${destinationPath}`);
process.exit(0);
