# TravelIQ Offline parser packs

Use **Settings → Parser packs → Import parser pack** to install a ZIP on this PC. A matching pack fills the usual PDF import form for review. Installing the same pack ID updates its rules. Remove a pack in Settings to fall back to the other installed packs and built-in formats. Keep a copy of any ZIP you want to install again or add on another PC.

A pack is a ZIP under 128 KB containing one UTF-8 `parser.json` file under 64 KB. It stores layout rules and does not include ticket PDFs or passenger data. It handles PDFs with selectable text.

```json
{
  "version": 1,
  "id": "example-agency",
  "name": "Example Agency",
  "match": ["Example Agency", "Travel Record"],
  "pnrLabel": "Record Code",
  "phoneLabel": "Traveller mobile",
  "passengers": {
    "start": "Guest name Ticket number",
    "end": "Airline Flight From To Departure Arrival",
    "separator": "\t",
    "name": 0,
    "ticketNumber": 1
  },
  "flights": {
    "start": "Airline Flight From To Departure Arrival",
    "end": "End itinerary",
    "separator": "\t",
    "airline": 0,
    "flightNumber": 1,
    "origin": 2,
    "destination": 3,
    "departure": 4,
    "arrival": 5,
    "dateFormat": "iso"
  }
}
```

- Pick at least two distinct, fixed markers that identify the layout. All must appear in the extracted text. The most recently installed matching pack takes precedence.
- Use exact heading lines for table boundaries. Matching ignores case and repeated whitespace. Columns start at zero. Use `"\t"` for visually separated PDF columns or a literal delimiter such as `"|"` if the ticket prints it.
- For a single labelled passenger, use `"passengers": {"nameLabel": "Traveller", "ticketLabel": "Ticket Number"}`. The ticket label is optional.
- Booking reference and customer phone labels are optional. Use a phone label that belongs to the passenger or customer. A labelled value can follow a colon, equals sign or hash, or appear on the next line after a standalone label.
- Use `iso` for `YYYY-MM-DD HH:mm` (also accepts `T`) or `dmy` for `DD/MM/YYYY HH:mm`. Times are local. The arrival column is optional.

Build and check a pack against a sample from the project directory.

```powershell
npx tsx scripts/build-parser-pack.ts path/to/parser.json path/to/sample.pdf path/to/example-agency.zip
```

The check confirms the layout matches and extracts passengers and complete flight legs. Compare the fields with the original ticket, especially each leg’s airports and times. Keep real sample tickets and extracted passenger values out of Git.
