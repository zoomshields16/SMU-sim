// Talks to the backend. If it can't be reached, the cards come from spots.json instead.
const API = 'http://127.0.0.1:8000/api';

// A random ID that this browser keeps, so your rating stays yours without an account.
function visitorId() {
  let id = localStorage.getItem('visitor');
  if (!id) localStorage.setItem('visitor', id = crypto.randomUUID());
  return id;
}

async function call(path, options = {}) {
  const headers = { 'X-Visitor-Id': visitorId(), ...options.body && { 'Content-Type': 'application/json' } };
  const response = await fetch(API + path, { ...options, headers, signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw Object.assign(new Error(`${path} returned ${response.status}`), { status: response.status });
  return response.status === 204 ? null : response.json();
}

let file;
const spotsFile = () => file ??= fetch('spots.json').then(r => r.json());

export async function getSpots() {
  try { return await call('/spots'); } catch (error) { console.warn('Using spots.json:', error.message); return spotsFile(); }
}

// Everything on one card. Opening it counts as a visit, which is saved first so the count includes it.
export async function visitSpot(number) {
  try {
    // A visit that can't be saved shouldn't stop the card from opening.
    await call(`/spots/${number}/visit`, { method: 'POST' }).catch(error => { if (!error.status) throw error; });
    return await call(`/spots/${number}`);
  } catch (error) {
    console.warn('Using spots.json:', error.message);
    return (await spotsFile()).find(s => s.number === number);
  }
}

export const rateSpot = (number, stars) => call(`/spots/${number}/rating`, { method: 'PUT', body: JSON.stringify({ stars }) });
