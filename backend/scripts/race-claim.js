// RACE TEST: create one listing, then fire N claim requests at it AT THE SAME TIME.
// Correct server: exactly 1 request gets 200, all others get 409.
//
// Usage (server must be running in another tab):   npm run race          (10 NGOs)
//                                                   npm run race -- 30    (30 NGOs)

const BASE = process.env.API_URL ?? 'http://localhost:5001/api/listings';
const N = Number(process.argv[2] ?? 10);

async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}

// 1. A fresh listing that expires in 2 hours
const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
const created = await call('POST', BASE, { foodName: 'Race test rajma chawal', quantity: 20, unit: 'plates', expiresAt });
if (created.status !== 201) {
  console.error('Could not create the test listing. Is the server running?', created);
  process.exit(1);
}
const id = created.json.data._id;
console.log(`Listing ${id} created. Firing ${N} claims at the same moment...\n`);

// 2. Start all N requests BEFORE awaiting any of them -> they hit the server together
const results = await Promise.all(
  Array.from({ length: N }, (_, i) =>
    call('PATCH', `${BASE}/${id}/claim`, { claimedBy: `NGO ${i + 1}` }).then((r) => ({ ngo: `NGO ${i + 1}`, ...r }))
  )
);

for (const r of results) {
  console.log(`${r.ngo.padEnd(7)} -> ${r.status}  ${r.status === 200 ? 'WON' : r.json.message}`);
}

// 3. What does the database say at the end?
const final = await call('GET', `${BASE}/${id}`);
const winners = results.filter((r) => r.status === 200);
console.log(`\n200 responses: ${winners.length}   409 responses: ${results.filter((r) => r.status === 409).length}`);
console.log(`Database says claimedBy = ${final.json.data.claimedBy}`);
console.log(
  winners.length === 1 && winners[0].ngo === final.json.data.claimedBy
    ? '\n✅ SAFE: exactly one NGO won, and it is the one the database recorded.'
    : `\n❌ RACE BUG: ${winners.length} NGOs were told they won, but only one name is in the database.`
);
