import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseTicket } from '../src/lib/pdf/parser';
import { readParserPack } from '../src/lib/pdf/parser-packs';

const pack = {
  version: 1,
  id: 'demo-agency',
  name: 'Demo Agency',
  match: ['Demo Agency', 'Travel Record'],
  pnrLabel: 'Record Code',
  phoneLabel: 'Traveller mobile',
  passengers: { start: 'Guests', end: 'Flights', separator: '|', name: 0, ticketNumber: 1 },
  flights: {
    start: 'Flights',
    end: 'End itinerary',
    separator: '|',
    airline: 0,
    flightNumber: 1,
    origin: 2,
    destination: 3,
    departure: 4,
  },
};
const text = [
  'Demo Agency',
  'Travel Record',
  'Record Code: TQ124',
  'Agency phone: 5550001234',
  'Traveller mobile: 5550000111',
  'Guests',
  'Anita Rao | 0000000000001',
  'Sam Rao | 0000000000002',
  'Flights',
  'Demo Air | DM 1 | TVM | BLR | 2026-12-09 07:30',
  'Demo Air | DM 2 | BLR | MAA | 2026-12-09 12:10',
  'End itinerary',
].join('\n');
const zip = (value: unknown, extra = {}) =>
  zipSync({ 'parser.json': strToU8(JSON.stringify(value)), ...extra });

describe('parser packs', () => {
  it('reads a ZIP and prefills passengers and every flight leg only for a matching layout', () => {
    const installed = readParserPack(zip(pack));
    const result = parseTicket(text, [installed]);
    expect(result).toMatchObject({
      parser: 'pack:demo-agency',
      pnr: 'TQ124',
      customerPhone: '5550000111',
      passengers: [
        { name: 'Anita Rao', ticketNumber: '0000000000001' },
        { name: 'Sam Rao', ticketNumber: '0000000000002' },
      ],
      segments: [
        { origin: 'TVM', destination: 'BLR', departure: '2026-12-09T07:30' },
        { origin: 'BLR', destination: 'MAA', departure: '2026-12-09T12:10' },
      ],
      confidence: 'review required',
    });
    expect(parseTicket(text.replace('Travel Record', 'Unknown document'), [installed]).parser).toBe(
      'labelled-ticket-v1',
    );
  });

  it('rejects unsupported pack versions, duplicate anchors, oversized data and extra ZIP entries', () => {
    expect(() => readParserPack(zip({ ...pack, version: 2 }))).toThrow();
    expect(() => readParserPack(zip({ ...pack, match: ['Demo Agency', 'demo agency'] }))).toThrow();
    expect(() => readParserPack(zip({ padding: 'x'.repeat(65_537) }))).toThrow();
    expect(() => readParserPack(zip(pack, { '../outside.txt': strToU8('not a rule') }))).toThrow();
  });

  it('leaves ambiguous dates for review and never falls back to an agency phone', () => {
    const { phoneLabel, ...withoutPhone } = pack;
    expect(phoneLabel).toBeDefined();
    const installed = readParserPack(zip(withoutPhone));
    const result = parseTicket(text.replace('2026-12-09 07:30', '09/12/26 07:30'), [installed]);
    expect(result.customerPhone).toBe('');
    expect(result.segments[0].departure).toBe('');
    expect(result.warnings.join(' ')).toMatch(/flight/i);
  });
});
