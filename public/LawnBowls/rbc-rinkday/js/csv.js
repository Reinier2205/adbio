// Writes one table as CSV. The mark at the start tells Excel that names like Mornè are in UTF-8.
export function csv({ columns, rows }) {
  const lines = [columns.map(({ title }) => title), ...rows.map((row) => row.map((value, i) => safe(value, columns[i].type)))];
  return new Blob(['\uFEFF', lines.map((line) => line.map(quote).join(',')).join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' });
}

// A typed name or reason that starts like a formula must not run as one.
const safe = (value, type) => (type === 'text' && /^[=+\-@\t\r]/.test(value ?? '') ? `'${value}` : value ?? '');
const quote = (value) => (/[",\r\n]/.test(value) ? `"${String(value).replaceAll('"', '""')}"` : String(value));
