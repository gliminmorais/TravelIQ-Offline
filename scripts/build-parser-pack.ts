import { readFile, stat, writeFile } from 'node:fs/promises';
import { zipSync } from 'fflate';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { MAX_PDF_BYTES, readTicketText } from '../src/lib/pdf/extract';
import { parseTicket } from '../src/lib/pdf/parser';
import { readParserPack } from '../src/lib/pdf/parser-packs';
import { segmentSchema } from '../src/lib/validation';

async function main() {
  const [manifest, sample, output] = process.argv.slice(2);
  if (!manifest || !sample || !output?.toLowerCase().endsWith('.zip'))
    throw Error('Usage: tsx scripts/build-parser-pack.ts parser.json sample.pdf output.zip');
  if ((await stat(manifest)).size > 64 * 1024 || (await stat(sample)).size > MAX_PDF_BYTES)
    throw Error('Use a parser.json under 64 KB and a PDF under 4 MB.');
  const zip = zipSync({ 'parser.json': new Uint8Array(await readFile(manifest)) });
  const pack = readParserPack(zip);
  const task = getDocument({
    data: new Uint8Array(await readFile(sample)),
    useSystemFonts: true,
    stopAtErrors: true,
  });
  const timer = setTimeout(() => void task.destroy(), 20_000);
  try {
    const { text, columns } = await readTicketText(await task.promise);
    const result = parseTicket(text, [pack], columns);
    if (result.parser !== 'pack:' + pack.id) throw Error('The pack did not match the sample PDF.');
    if (
      !result.passengers.length ||
      !result.segments.length ||
      result.segments.some((flight) => !segmentSchema.safeParse(flight).success)
    )
      throw Error('The sample needs complete passenger and flight information before packaging.');
    await writeFile(output, zip, { flag: 'wx' });
    console.log(
      JSON.stringify({
        pack: pack.id,
        passengers: result.passengers.length,
        flightLegs: result.segments.length,
        bookingReferenceFound: Boolean(result.pnr),
        passengerPhoneFound: Boolean(result.customerPhone),
      }),
    );
  } finally {
    clearTimeout(timer);
    await task.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Could not build parser pack.');
  process.exitCode = 1;
});
