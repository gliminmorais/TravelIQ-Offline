import { unzipSync } from 'fflate';
import { z } from 'zod';
import { segmentSchema } from '../validation';

const label = z.string().trim().min(1).max(100);
const column = z.number().int().min(0).max(31);
const table = {
  start: label,
  end: label,
  separator: z
    .string()
    .min(1)
    .max(8)
    .refine((value) => !/[\r\n]/.test(value)),
};
const lineKey = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
const schema = z.strictObject({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
  name: label,
  match: z
    .array(label)
    .min(2)
    .max(8)
    .refine((values) => new Set(values.map(lineKey)).size === values.length),
  pnrLabel: label.optional(),
  phoneLabel: label.optional(),
  passengers: z.union([
    z.strictObject({ nameLabel: label, ticketLabel: label.optional() }),
    z.strictObject({ ...table, name: column, ticketNumber: column.optional() }),
  ]),
  flights: z.strictObject({
    ...table,
    airline: column,
    flightNumber: column,
    origin: column,
    destination: column,
    departure: column,
    arrival: column.optional(),
    dateFormat: z.enum(['iso', 'dmy']).optional(),
  }),
});
export type ParserPack = z.infer<typeof schema>;

const maxZipBytes = 128 * 1024;
const maxRuleBytes = 64 * 1024;
const maxPacks = 24;
const storeKey = 'traveliq-parser-packs-v1';

export function readParserPack(bytes: Uint8Array): ParserPack {
  if (bytes.byteLength > maxZipBytes) throw Error('Choose a parser pack ZIP under 128 KB.');
  let entries = 0;
  let content: unknown;
  try {
    const files = unzipSync(bytes, {
      filter(file) {
        entries += 1;
        return entries === 1 && file.name === 'parser.json' && file.originalSize <= maxRuleBytes;
      },
    });
    const rule = files['parser.json'];
    if (entries !== 1 || !rule || rule.byteLength > maxRuleBytes) throw Error();
    content = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rule));
  } catch {
    throw Error('Choose a ZIP containing one UTF-8 parser.json file under 64 KB.');
  }
  const result = schema.safeParse(content);
  if (!result.success) throw Error('This parser pack has an unsupported version or invalid rules.');
  return result.data;
}

export async function loadParserPack(file: File) {
  if (!file.name.toLowerCase().endsWith('.zip') || file.size > maxZipBytes)
    throw Error('Choose a parser pack ZIP under 128 KB.');
  return readParserPack(new Uint8Array(await file.arrayBuffer()));
}

export function installedParserPacks(): ParserPack[] {
  try {
    const result = z
      .array(schema)
      .max(maxPacks)
      .safeParse(JSON.parse(localStorage.getItem(storeKey) || '[]'));
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export function saveParserPacks(packs: ParserPack[]) {
  if (packs.length > maxPacks) throw Error('Remove a pack before installing another.');
  localStorage.setItem(storeKey, JSON.stringify(packs));
}

function field(lines: string[], key?: string) {
  if (!key) return '';
  for (const [index, line] of lines.entries()) {
    const splitAt = line.search(/[:=#]/);
    if (splitAt >= 0 && lineKey(line.slice(0, splitAt)) === lineKey(key))
      return line.slice(splitAt + 1).trim();
    if (lineKey(line) === lineKey(key)) return lines[index + 1]?.trim() || '';
  }
  return '';
}

function rows(lines: string[], table: { start: string; end: string; separator: string }) {
  const start = lines.findIndex((line) => lineKey(line) === lineKey(table.start));
  const end = lines.findIndex(
    (line, index) => index > start && lineKey(line) === lineKey(table.end),
  );
  if (start < 0 || end < 0) return [];
  return lines
    .slice(start + 1, end)
    .filter((line) => line.includes(table.separator))
    .map((line) => line.split(table.separator).map((cell) => cell.trim()));
}

function flightTime(value: string, format: 'iso' | 'dmy' = 'iso') {
  let iso = value.replace(' ', 'T');
  if (format === 'dmy') {
    const parts = value.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}:\d{2})$/);
    iso = parts ? `${parts[3]}-${parts[2]}-${parts[1]}T${parts[4]}` : '';
  }
  return segmentSchema.shape.departure.safeParse(iso).success ? iso : '';
}

export function parseWithPack(text: string, packs: ParserPack[]) {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim());
  const haystack = lineKey(text);
  const pack = packs.find((item) =>
    item.match.every((marker) => haystack.includes(lineKey(marker))),
  );
  if (!pack) return;
  const passengers = pack.passengers;
  const people =
    'nameLabel' in passengers
      ? [
          {
            name: field(lines, passengers.nameLabel),
            ticketNumber: field(lines, passengers.ticketLabel),
          },
        ]
      : rows(lines, passengers).map((row) => ({
          name: row[passengers.name] || '',
          ticketNumber:
            passengers.ticketNumber === undefined ? '' : row[passengers.ticketNumber] || '',
        }));
  const flights = pack.flights;
  const airport = (cell?: string) => cell?.toUpperCase().match(/^[A-Z]{3}$/)?.[0] || '';
  const flightRows = rows(lines, flights);
  const segments = flightRows
    .map((row) => ({
      airline: (row[flights.airline] || '').slice(0, 80),
      flightNumber: (row[flights.flightNumber] || '').slice(0, 16),
      origin: airport(row[flights.origin]),
      destination: airport(row[flights.destination]),
      departure: flightTime(row[flights.departure] || '', flights.dateFormat),
      arrival:
        flights.arrival === undefined
          ? ''
          : flightTime(row[flights.arrival] || '', flights.dateFormat),
    }))
    .filter((leg) => leg.origin || leg.destination);
  const phone = field(lines, pack.phoneLabel).replace(/\s+/g, ' ');
  const digits = phone.replace(/\D/g, '').length;
  const names = people.filter((person) => person.name.length >= 2 && person.name.length <= 100);
  const warnings = [
    'Verify every extracted field against the original ticket. Enter financial values manually.',
  ];
  if (!names.length || names.length > 20)
    warnings.push('Check the passenger list against the ticket.');
  if (
    !segments.length ||
    segments.length !== flightRows.length ||
    segments.length > 12 ||
    segments.some((leg) => !leg.airline || !leg.origin || !leg.destination || !leg.departure)
  )
    warnings.push('Check the flight rows, airports, and local times against the ticket.');
  return {
    parser: `pack:${pack.id}`,
    pnr:
      field(lines, pack.pnrLabel)
        .toUpperCase()
        .match(/^[A-Z0-9-]{4,20}$/)?.[0] || '',
    customerPhone: /^\+?[0-9 ()-]{7,20}$/.test(phone) && digits >= 7 && digits <= 15 ? phone : '',
    passengers: names
      .slice(0, 20)
      .map((person) => ({ ...person, ticketNumber: person.ticketNumber.slice(0, 30) })),
    segments: segments.slice(0, 12),
    warnings,
    confidence: 'review required' as const,
  };
}
