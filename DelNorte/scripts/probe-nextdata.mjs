const id = '21201753675';
const browserUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

for (const ua of [browserUA, 'facebookexternalhit/1.1 (+http://facebook.com)']) {
  const r = await fetch(`https://www.strava.com/activities/${id}`, { headers: { 'User-Agent': ua } });
  const t = await r.text();
  console.log('\n=== UA:', ua.slice(0, 30), 'status', r.status, 'len', t.length, '===');
  for (const k of [
    'movingTime', 'distanceInMeters', 'elevGain', 'elevationGain',
    'summary",', 'activitySummary', 'stats', 'moving":', 'distance":',
    'km<', 'elevation gain', 'Duration', 'Pace',
  ]) {
    let i = t.indexOf(k);
    const hits = [];
    while (i !== -1 && hits.length < 2) {
      hits.push(t.slice(Math.max(0, i - 60), i + 100).replace(/\s+/g, ' '));
      i = t.indexOf(k, i + 1);
    }
    console.log(k, '=>', hits.length ? hits : 'none');
  }
}
