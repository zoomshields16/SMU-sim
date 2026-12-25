// The card that flies out of a badge when you click it.
import { rateSpot, visitSpot } from './api.js';

const card = document.createElement('div'); card.id = 'card'; document.body.appendChild(card);
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
const found = () => JSON.parse(localStorage.getItem('found') || '[]');

// Cards without their own drawing show their badge on a brick wall.
function badge(no) { const v = document.querySelector(`.mk[data-no='${no}'] .coin`)?.cloneNode(true); const b = el('div', '', 'plain'); if (v) { v.style.animation = 'none'; b.append(v); } return b; }
// Shug's storefront.
function shugsArt() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 72; const g = c.getContext('2d');
  const r = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  r(0,0,128,72,'#9fb0b8'); r(0,12,128,8,'#b3bdb9');
  for (let y = 8; y < 52; y += 3) for (let x = (y % 2) * 3; x < 128; x += 7) r(x, y, 6, 2, ['#8d5443','#95604c','#844b3c'][(x * 3 + y * 5) % 3]);
  r(0,6,128,3,'#d8cbb0'); r(0,50,128,22,'#a39b8c'); for (let x = 0; x < 128; x += 16) r(x,50,1,22,'#8f8778'); r(0,61,128,1,'#8f8778');
  r(10,24,38,23,'#3b3530'); r(12,26,16,19,'#c9a765'); r(30,26,16,19,'#c9a765'); r(12,40,34,5,'#7b5636');
  for (const x of [14,20,32,38]) { r(x,36,5,4,'#a97440'); r(x+2,37,1,2,'#c9a765'); }
  for (let x = 7; x < 52; x += 6) r(x,19,3,5,'#d8cbb0'), r(x+3,19,3,5,'#4f5c78');
  r(56,24,15,26,'#4b362a'); r(58,27,11,14,'#8fa0a6'); r(67,42,2,2,'#d9c48a');
  g.lineWidth = 6; g.strokeStyle = '#6e4a29'; g.beginPath(); g.arc(97,28,11,0,7); g.stroke();
  g.lineWidth = 4; g.strokeStyle = '#b98249'; g.beginPath(); g.arc(97,27,11,0,7); g.stroke();
  for (const [x,y] of [[88,20],[95,15],[104,19],[108,27],[104,36],[93,38],[86,30]]) r(x,y,2,1,'#e9dcba');
  r(80,53,22,2,'#d8cbb0'); r(90,55,2,11,'#5c5348'); r(86,66,10,1,'#5c5348');
  return c;
}

// Timmy the pigeon, bandaged wing and all. Each letter is one pixel.
const TIMMY = ['....................','...........kkkk.....','..........khhhhk....','.........khhhwkhk...','.........khhhkkhkoo.','.........khhhhhhkook','..........kgghhk.kk.','.........kgpgghk....','..kkkkkkkkpgppk.....','.kddllllllkgpgk.....','kdddlwwlllllkhhk....','kkdlwwrwlllllhhk....','.kdlwrrrwllllhhk....','..kdlwrwllllhhk.....','...kdwwllllhhk......','....kkdllhhkk.......','......kkokkok.......','........o..o........','.......oo.oo........'];
const INK = { k: '#2b2d35', h: '#8d93a0', l: '#a9aeb8', d: '#666b78', g: '#5f8a78', p: '#80688f', w: '#f4ecd9', o: '#d98a4e', r: '#b8483a' };
const timmy = document.createElement('div'); timmy.id = 'timmy'; document.body.appendChild(timmy);
{ const c = document.createElement('canvas'); c.width = 20; c.height = TIMMY.length; const g = c.getContext('2d'); TIMMY.forEach((row, y) => [...row].forEach((k, x) => { if (INK[k]) { g.fillStyle = INK[k]; g.fillRect(x, y, 1, 1); } })); timmy.append(c, el('span', 'coo!')); }
function popTimmy(delay) {
  timmy.style.left = card.offsetLeft - 88 + 'px'; timmy.style.top = card.offsetTop - 14 + 'px'; timmy.classList.add('out');
  if (calm) return;
  timmy.animate([{ transform: 'translate(90px, 70px) scale(.1) rotate(50deg)', opacity: 0 }, { transform: 'translate(60px, 40px) scale(.4) rotate(30deg)', opacity: 1, offset: .15 }, { transform: 'translate(-14px, -26px) scale(1.25) rotate(-14deg)', offset: .5, easing: 'ease-in' }, { transform: 'translate(0, 4px) scale(1.12, .84)', offset: .72 }, { transform: 'translate(0, -8px) scale(.96, 1.06)', offset: .86 }, { transform: 'none' }], { duration: 850, delay, fill: 'backwards', easing: 'ease-out' });
}
addEventListener('resize', () => { if (timmy.classList.contains('out')) { timmy.style.left = card.offsetLeft - 88 + 'px'; } });
let current, moving, asked = 0;
// How far the card has to move and shrink to sit exactly on its badge.
function atBadge(no) {
  const b = document.querySelector(`.mk[data-no='${no}'] .coin`)?.getBoundingClientRect();
  if (!b || !b.width && !b.height) return 'translate(0px, 60px) scale(.05)';
  const x = b.left + b.width / 2 - card.offsetLeft - card.offsetWidth / 2, y = b.top + b.height / 2 - card.offsetTop - card.offsetHeight / 2;
  return `translate(${x}px, ${y}px) scale(.09)`;
}
const pose = (place, turn) => `perspective(1100px) ${place} rotateY(${turn}deg)`;
function dealCard(no, rare) {
  current = no; timmy.classList.remove('out'); if (rare?.slug === 'timmy') popTimmy(900); moving?.cancel(); card.classList.add('open');
  if (calm) return;
  const back = el('div', '', 'back'); back.append(el('b', 'SMU'), el('span', 'CAMPUS EXPLORER')); back.style.height = card.scrollHeight + 'px'; card.append(back);
  const time = 850, home = 'translate(0px, 0px) scale(1)';
  moving = card.animate([
    { transform: pose(atBadge(no), 180), easing: 'cubic-bezier(.2,.8,.3,1)' },
    { transform: pose('translate(0px, -10px) scale(1.04)', 180), offset: .5, easing: 'ease-in' },
    { transform: pose('translate(0px, -10px) scale(1.06)', 90), offset: .7, easing: 'ease-out' },
    { transform: pose(home, 0) }], time);
  back.animate([{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0, offset: .7 }, { opacity: 0 }], time).onfinish = () => back.remove();
  [...card.querySelector('.in').children].forEach((n, i) => n.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: time * .74 + i * 45, fill: 'backwards', easing: 'ease-out' }));
  const shine = el('div', '', rare ? 'shine gold' : 'shine'); card.querySelector('.art').append(shine);
  shine.animate([{ transform: 'translateX(-130%) skewX(-20deg)' }, { transform: 'translateX(330%) skewX(-20deg)' }], { duration: 800, delay: time + 100, iterations: rare ? 3 : 1, fill: 'both' }).onfinish = () => shine.remove();
  card.querySelector('.rare')?.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 450, delay: time, fill: 'backwards' });
}
function closeCard() {
  asked++; // forget a card that's still loading
  if (!card.classList.contains('open')) return;
  timmy.classList.remove('out'); const done = () => card.classList.remove('open');
  moving?.cancel(); if (calm) return done();
  moving = card.animate([{ transform: pose('translate(0px, 0px) scale(1)', 0), opacity: 1 }, { transform: pose(atBadge(current), -90), opacity: .4 }], { duration: 280, easing: 'ease-in' });
  moving.onfinish = done;
}
function popBadge(no) {
  const coin = document.querySelector(`.mk[data-no='${no}'] .coin`); if (!coin || calm) return;
  coin.parentElement.animate([{ scale: .78 }, { scale: 1.35 }, { scale: .7 }, { scale: .78 }], { duration: 420, easing: 'ease-out' });
  const ring = el('div', '', 'ring'); coin.parentElement.append(ring);
  ring.animate([{ transform: 'scale(.6)', opacity: .9 }, { transform: 'scale(2.6)', opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = () => ring.remove();
}

// Five stars to click, and the average under them.
function ratingRow(d) {
  const row = el('div', '', 'rate'), stars = el('div', '', 'stars'), note = el('div', '', 'note'); note.setAttribute('role', 'status');
  const buttons = [1, 2, 3, 4, 5].map(n => { const b = el('button', '\u2605'); b.type = 'button'; b.setAttribute('aria-label', `${n} star${n > 1 ? 's' : ''}`); b.onclick = () => rate(n); return b; });
  const light = n => buttons.forEach((b, i) => b.classList.toggle('on', i < n));
  const show = () => {
    light(d.my_rating); buttons.forEach((b, i) => b.setAttribute('aria-pressed', i + 1 === d.my_rating));
    note.textContent = d.rating_count ? `${d.average_rating.toFixed(1)} from ${d.rating_count} rating${d.rating_count > 1 ? 's' : ''}` : 'No ratings yet. Be the first!';
  };
  async function rate(n) {
    buttons.forEach(b => b.disabled = true);
    try {
      Object.assign(d, await rateSpot(d.number, n)); show();
      if (!calm) buttons.slice(0, n).forEach((b, i) => b.animate([{ transform: 'none' }, { transform: 'scale(1.5) rotate(-12deg)' }, { transform: 'none' }], { duration: 300, delay: i * 60 }));
    } catch (error) { show(); note.textContent = error.status === 429 ? 'That\u2019s a lot of ratings! Try again later.' : 'Couldn\u2019t save your rating. Try again.'; }
    buttons.forEach(b => b.disabled = false);
  }
  buttons.forEach((b, i) => b.onpointerenter = () => { if (!b.disabled) light(i + 1); }); stars.onpointerleave = () => light(d.my_rating);
  stars.append(...buttons); row.append(el('h3', 'Your rating'), stars, note); show();
  return row;
}

export async function openCard(no) {
  popBadge(no); const ask = ++asked;
  const mark = document.querySelector(`.mk[data-no='${no}']`); mark?.classList.add('loading');
  const d = await visitSpot(no); mark?.classList.remove('loading');
  if (ask === asked) showCard(d); // unless another card was clicked in the meantime
}

function showCard(d) {
  const no = d.number, live = 'visit_count' in d; // spots.json has no visits or ratings
  card.replaceChildren(); card.scrollTop = 0;
  const box = el('div', '', 'in'), top = el('div', '', 'top'), x = el('button', 'X', 'x');
  x.onclick = closeCard; x.setAttribute('aria-label', 'Close');
  top.append(el('h2', d.name), el('span', '#' + no, 'no')); box.append(top); card.append(box, x);
  const rare = d.encounters.find(e => params.has(e.slug) || Math.random() * 100 < e.chance_percent);
  if (rare) localStorage.setItem('found', JSON.stringify([...new Set([...found(), rare.slug])]));
  const pic = el('div', '', 'art'); pic.append(d.number === '006' ? shugsArt() : badge(d.number)); box.append(pic);
  if (rare) { const b = el('div', '', 'rare'); b.append(el('b', `You found ${rare.name}!`), el('span', rare.text)); box.append(b); }
  box.append(el('span', d.category.name, 'type'), el('div', d.tagline, 'tag2'), el('p', d.description));
  const dl = el('dl'); for (const [k, v] of [['Founded', d.founded], ['Best time', d.best_time], ['Address', d.address], ['Visits', live && d.visit_count.toLocaleString()]]) if (v) dl.append(el('dt', k), el('dd', String(v)));
  box.append(dl); if (live) box.append(ratingRow(d)); if (d.facts.length) box.append(el('h3', 'Fun facts')); const ul = el('ul'); d.facts.forEach(f => ul.append(el('li', f))); box.append(ul);
  const n = d.encounters.filter(e => found().includes(e.slug)).length;
  if (d.encounters.length) box.append(el('div', `Rare finds: ${n} of ${d.encounters.length}`, 'found'));
  dealCard(no, rare);
}
addEventListener('keydown', e => { if (e.key === 'Escape') closeCard(); });
