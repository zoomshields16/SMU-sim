// Talks to the backend. If it can't be reached, the cards come from spots.json instead.
const API = 'http://127.0.0.1:8000/api';

// A random ID that this browser keeps, so your rating stays yours without an account.
function visitorId() {
  let id = localStorage.getItem('visitor');
  if (!id) localStorage.setItem('visitor', id = crypto.randomUUID());
  return id;
}

async function call(path, { signal = AbortSignal.timeout(3000), anonymous, ...options } = {}) {
  const headers = { ...!anonymous && { 'X-Visitor-Id': visitorId() }, ...options.body && { 'Content-Type': 'application/json' } };
  const response = await fetch(API + path, { ...options, headers, signal });
  if (!response.ok) throw Object.assign(new Error(`${path} returned ${response.status}`), { status: response.status });
  return response.status === 204 ? null : response.json();
}

let file;
function spotsFile() {
  file ??= fetch('spots.json').then(r => { if (!r.ok) throw new Error(`spots.json returned ${r.status}`); return r.json(); });
  file.catch(() => { file = null; }); // try again next time
  return file;
}

let list = [];
export async function getSpots() {
  try {
    list = await call('/spots', { anonymous: true }); // no ID needed, which saves the browser a request
    if (!list.length) throw new Error('the database has no spots');
  } catch (error) { console.warn('Using spots.json:', error.message); list = await spotsFile(); }
  return list;
}

// Everything on one card. Opening it counts as a visit, which is saved first so the count includes it.
let retryAt = 0; // after the API doesn't answer, use the file for a while so cards open right away
export async function visitSpot(number) {
  if (Date.now() >= retryAt) try {
    const signal = AbortSignal.timeout(3000); // for both calls together
    // A visit that can't be saved shouldn't stop the card from opening.
    await call(`/spots/${number}/visit`, { method: 'POST', signal }).catch(error => { if (!error.status) throw error; });
    return await call(`/spots/${number}`, { signal });
  } catch (error) {
    console.warn('Using spots.json:', error.message);
    if (!error.status) retryAt = Date.now() + 30000;
  }
  const saved = (await spotsFile().catch(() => [])).find(s => s.number === number);
  return saved ?? { ...list.find(s => s.number === number), description: 'Couldn\u2019t load the rest of this card. Try again in a bit.', facts: [], encounters: [] };
}

export const rateSpot = (number, stars) => call(`/spots/${number}/rating`, { method: 'PUT', body: JSON.stringify({ stars }) });
