// RACE TEST: create one listing, then fire N claim requests at it AT THE SAME TIME.
// Correct server: exactly 1 request gets 200, all others get 409.
//
// Usage (server must be running in another tab):   npm run race          (10 NGOs)
//                                                   npm run race -- 30    (30 NGOs)
//
// Day 5: claiming needs a login, so the script first registers 1 provider and N NGO
// accounts (fresh emails every run), then fires the N claims together.

const API = process.env.API_URL ?? 'http://localhost:5001/api';
const N = Number(process.argv[2] ?? 10);
const run = Date.now(); // makes every email unique, so the script can run many times

async function call(method, url, body, token) {
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}

async function registerUser(name, role) {
  const email = `${name.toLowerCase().replace(/\s+/g, '-')}-${run}@race.test`;
  const res = await call('POST', `${API}/auth/register`, { name, email, password: 'race-password', role });
  if (res.status !== 201) {
    console.error(`Could not register ${name}. Is the server running, and is JWT_SECRET in .env?`, res);
    process.exit(1);
  }
  return { id: res.json.data._id, token: res.json.token, name };
}

// 1. One provider posts a listing that expires in 2 hours
const provider = await registerUser('Race Provider', 'PROVIDER');
const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
const created = await call(
  'POST',
  `${API}/listings`,
  { foodName: 'Race test rajma chawal', quantity: 20, unit: 'plates', expiresAt },
  provider.token
);
if (created.status !== 201) {
  console.error('Could not create the test listing.', created);
  process.exit(1);
}
const id = created.json.data._id;

// 2. N NGOs log in (one after another: this part is slow because of bcrypt, and not the race)
const ngos = [];
for (let i = 1; i <= N; i++) ngos.push(await registerUser(`NGO ${i}`, 'NGO'));
console.log(`Listing ${id} created, ${N} NGOs logged in. Firing ${N} claims at the same moment...\n`);

// 3. Start all N claims BEFORE awaiting any of them -> they hit the server together
const results = await Promise.all(
  ngos.map((ngo) => call('PATCH', `${API}/listings/${id}/claim`, null, ngo.token).then((r) => ({ ngo, ...r })))
);

for (const r of results) {
  console.log(`${r.ngo.name.padEnd(7)} -> ${r.status}  ${r.status === 200 ? 'WON' : r.json.message}`);
}

// 4. What does the database say at the end?
const final = await call('GET', `${API}/listings/${id}`);
const winners = results.filter((r) => r.status === 200);
console.log(`\n200 responses: ${winners.length}   409 responses: ${results.filter((r) => r.status === 409).length}`);
console.log(`Database says claimedBy = ${final.json.data.claimedBy}`);
console.log(
  winners.length === 1 && winners[0].ngo.id === final.json.data.claimedBy
    ? `\n✅ SAFE: exactly one NGO won (${winners[0].ngo.name}), and it is the one the database recorded.`
    : `\n❌ RACE BUG: ${winners.length} NGOs were told they won, but only one id is in the database.`
);
