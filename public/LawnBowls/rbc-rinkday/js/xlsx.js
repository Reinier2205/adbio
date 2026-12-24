// Writes an Excel file: a zip, without compression, of a few small XML files.
// A sheet is { name, columns: [{ title, width, type }], rows }. Types: text, number, decimal and date (as 2027-01-09).
const NAMESPACE = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATION = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const STYLES = { text: 0, number: 0, decimal: 2, date: 3 };
const HEADING = 1;

const escape = (text) => String(text)
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/[&<>"]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
const daysSince1900 = (date) => Math.round((Date.parse(`${date}T00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);

function cell(value, type) {
  if (value === null || value === undefined || value === '') return '<c/>';
  if (type === 'text') return `<c s="${STYLES.text}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
  return `<c s="${STYLES[type]}"><v>${type === 'date' ? daysSince1900(value) : value}</v></c>`;
}

const sheetXml = ({ columns, rows }) => `<worksheet xmlns="${NAMESPACE}">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${columns.map(({ width }, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>
<sheetData><row>${columns.map(({ title }) => `<c s="${HEADING}" t="inlineStr"><is><t>${escape(title)}</t></is></c>`).join('')}</row>
${rows.map((row) => `<row>${row.map((value, i) => cell(value, columns[i].type)).join('')}</row>`).join('\n')}</sheetData>
</worksheet>`;

const STYLE_SHEET = `<styleSheet xmlns="${NAMESPACE}">
<numFmts count="2"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="d\\ mmm\\ yyyy"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="4"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/></cellXfs>
</styleSheet>`;

export function xlsx(sheets) {
  const part = (i) => `worksheets/sheet${i + 1}.xml`;
  const kind = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Override PartName="/xl/workbook.xml" ContentType="${kind}.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="${kind}.styles+xml"/>
${sheets.map((_, i) => `<Override PartName="/xl/${part(i)}" ContentType="${kind}.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': relations([['officeDocument', 'xl/workbook.xml']]),
    'xl/workbook.xml': `<workbook xmlns="${NAMESPACE}" xmlns:r="${RELATION}"><sheets>${sheets.map(({ name }, i) =>
      `<sheet name="${escape(name)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relations([...sheets.map((_, i) => ['worksheet', part(i)]), ['styles', 'styles.xml']]),
    'xl/styles.xml': STYLE_SHEET,
    ...Object.fromEntries(sheets.map((sheet, i) => [`xl/${part(i)}`, sheetXml(sheet)])),
  };
  return zip(files);
}

const relations = (list) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) =>
  `<Relationship Id="r${i + 1}" Type="${RELATION}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

const CHECKSUMS = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
  return value;
});
const checksum = (bytes) => ~bytes.reduce((sum, byte) => CHECKSUMS[(sum ^ byte) & 0xFF] ^ (sum >>> 8), ~0) >>> 0;

function zip(files) {
  const text = new TextEncoder();
  const numbers = (...pairs) => pairs.flatMap(([size, value]) => Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 0xFF));
  const contents = [];
  const index = [];
  let position = 0;
  for (const [path, xml] of Object.entries(files)) {
    const name = text.encode(path);
    const bytes = text.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`);
    // Version, flags, no compression, time, date (1 January 1980), checksum, both sizes, name length, no extras.
    const about = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, checksum(bytes)], [4, bytes.length], [4, bytes.length], [2, name.length], [2, 0]];
    const header = Uint8Array.from(numbers([4, 0x04034B50], ...about));
    contents.push(header, name, bytes);
    index.push(Uint8Array.from(numbers([4, 0x02014B50], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, position])), name);
    position += header.length + name.length + bytes.length;
  }
  const count = Object.keys(files).length;
  const indexSize = index.reduce((sum, { length }) => sum + length, 0);
  const end = Uint8Array.from(numbers([4, 0x06054B50], [2, 0], [2, 0], [2, count], [2, count], [4, indexSize], [4, position], [2, 0]));
  return new Blob([...contents, ...index, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
