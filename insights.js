/* Farm insights: everything here is worked out on the phone from the saved counts. */
(function (root) {
  const NONAME = '(no name)';
  // ripeness labels that mean "can be picked now" for each crop
  const READY = { palm: ['Ripe', 'Overripe / rotten'], date: ['Brown (Rutab / Tamar)'], citrus: ['Orange / yellow'], lemon: ['Yellow'], mango: ['Yellow / red'] };
  const countOf = r => (r.expected != null ? r.expected : r.total);       // a hand count beats the app's count
  const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return !n ? 0 : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const sum = a => a.reduce((x, y) => x + y, 0);

  function ripeness(recs) {
    let graded = 0, ready = 0, over = 0; const counts = {};
    for (const r of recs) {
      if (!r.ripe) continue;
      for (const [label, n] of Object.entries(r.ripe.counts)) {
        counts[label] = (counts[label] || 0) + n;
        if (label === 'Not sure') continue;                                // unknown fruit must not count as unripe
        graded += n;
        if ((READY[r.k] || []).includes(label)) ready += n;
        if (label === 'Overripe / rotten') over += n;
      }
    }
    return { counts, graded, ready, over, readyShare: graded ? ready / graded : null, overShare: graded ? over / graded : null };
  }

  function compute(records, unitKg, opts = {}) {
    const now = opts.now || Date.now();
    const recs = records.filter(r => (!opts.crop || r.k === opts.crop) && (!opts.days || now - r.at <= opts.days * 864e5));
    const kgOf = r => countOf(r) * unitKg(r.k);

    const groups = new Map();
    for (const r of recs) {
      const key = (r.block || NONAME) + '\u0000' + r.k;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    const blocks = [...groups.values()].map(g => {
      const xs = g.map(countOf), n = xs.length, mean = sum(xs) / n;
      const sd = n > 1 ? Math.sqrt(sum(xs.map(x => (x - mean) ** 2)) / (n - 1)) : null;
      const cv = sd != null && mean > 0 ? sd / mean : null;
      return {
        block: g[0].block || NONAME, k: g[0].k, crop: g[0].crop, emoji: g[0].emoji, n, mean, cv,
        // samples needed so the block average is within about +/-10% (95% confidence)
        need: cv == null ? null : Math.max(2, Math.ceil((1.96 * cv / 0.1) ** 2)),
        kgPerTree: mean * unitKg(g[0].k), last: Math.max(...g.map(r => r.at)), ripe: ripeness(g), flags: []
      };
    });

    for (const b of blocks) {
      const peers = blocks.filter(o => o.k === b.k && o.block !== NONAME);
      const mid = median(peers.map(o => o.mean));
      if (b.block !== NONAME && peers.length >= 3 && b.n >= 3 && b.mean < 0.7 * mid) b.flags.push({ t: 'low', msg: `${Math.round((1 - b.mean / mid) * 100)}% fewer per tree than your middle block` });
      if (b.ripe.graded >= 5 && b.ripe.overShare >= 0.2) b.flags.push({ t: 'urgent', msg: `${Math.round(b.ripe.overShare * 100)}% of graded bunches look overripe` });
      else if (b.ripe.graded >= 5 && b.ripe.readyShare >= 0.6) b.flags.push({ t: 'harvest', msg: `${Math.round(b.ripe.readyShare * 100)}% of graded fruit looks ready` });
      if (b.n < 5) b.flags.push({ t: 'sample', msg: `only ${b.n} sample${b.n > 1 ? 's' : ''}; count at least 5 trees` });
      else if (b.need > b.n) b.flags.push({ t: 'sample', msg: `count about ${b.need - b.n} more trees for a ±10% average` });
    }
    const rank = b => (b.flags.some(f => f.t === 'urgent') ? 0 : b.flags.some(f => f.t === 'harvest') ? 1 : b.flags.some(f => f.t === 'low') ? 2 : 3);
    blocks.sort((a, b) => rank(a) - rank(b) || b.last - a.last);

    // accuracy against the hand counts people typed in
    const pairs = recs.filter(r => r.expected != null && r.expected > 0);
    const accuracy = pairs.length ? {
      n: pairs.length,
      err: sum(pairs.map(r => Math.abs(r.total - r.expected) / r.expected)) / pairs.length,
      bias: sum(pairs.map(r => r.total)) / sum(pairs.map(r => r.expected)) - 1
    } : null;

    // one bar per day: average per sample (only meaningful for a single crop)
    const byDay = new Map();
    for (const r of recs) { const d = new Date(r.at), key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); if (!byDay.has(key)) byDay.set(key, []); byDay.get(key).push(countOf(r)); }
    const trend = [...byDay.entries()].sort((a, b) => a[0] - b[0]).slice(-14).map(([day, xs]) => ({ day, n: xs.length, mean: sum(xs) / xs.length }));

    const kinds = new Set(recs.map(r => r.k));
    return {
      samples: recs.length, fruit: sum(recs.map(countOf)), kg: sum(recs.map(kgOf)), blocks, accuracy, trend,
      oneCrop: kinds.size === 1 ? [...kinds][0] : null, crops: [...kinds],
      ripe: kinds.size === 1 ? ripeness(recs) : null, points: recs.filter(r => r.lat != null && r.lon != null).map(r => ({ lat: r.lat, lon: r.lon, v: countOf(r), k: r.k })), recs
    };
  }

  if (typeof module !== 'undefined') { module.exports = { compute, ripeness, median }; return; }

  /* ---------- screen ---------- */
  const F = root.FC, $ = id => document.getElementById(id), esc = F.esc;
  const fmt = x => Math.round(x).toLocaleString();
  const weight = kg => (kg >= 1000 ? (kg / 1000).toFixed(2) + ' t' : fmt(kg) + ' kg');
  const price = () => +localStorage.getItem('price.' + $('iCrop').value) || 0;
  let data = null;

  const FLAG = { urgent: ['⚠', 'var(--bad)'], harvest: ['✂', 'var(--ok)'], low: ['▼', 'var(--acc)'], sample: ['＋', 'var(--mute)'] };

  function trendSvg(t) {
    if (t.length < 2) return '';
    const max = Math.max(...t.map(d => d.mean)) || 1, w = 300 / t.length;
    return `<svg viewBox="0 0 300 92" style="width:100%;display:block">${t.map((d, i) => {
      const h = Math.max(2, d.mean / max * 62);
      return `<rect x="${i * w + 3}" y="${74 - h}" width="${w - 6}" height="${h}" rx="3" fill="#3ddc84"/><text x="${i * w + w / 2}" y="${70 - h}" text-anchor="middle" font-size="9" fill="#eef5ea">${d.mean.toFixed(0)}</text><text x="${i * w + w / 2}" y="88" text-anchor="middle" font-size="8" fill="#8fa894">${new Date(d.day).getDate()}/${new Date(d.day).getMonth() + 1}</text>`;
    }).join('')}</svg>`;
  }

  // simple position map (no map tiles, so it works offline): brighter and bigger = more fruit
  function mapSvg(p) {
    if (p.length < 2) return '';
    const la = p.map(q => q.lat), lo = p.map(q => q.lon), minA = Math.min(...la), maxA = Math.max(...la), minO = Math.min(...lo), maxO = Math.max(...lo);
    const kx = Math.cos((minA + maxA) / 2 * Math.PI / 180), span = Math.max((maxO - minO) * kx, maxA - minA, 1e-5), max = Math.max(...p.map(q => q.v)) || 1;
    const metres = span * 111320;
    return `<svg viewBox="0 0 300 300" style="width:100%;display:block;background:var(--card2);border-radius:10px">${p.map(q => {
      const x = 150 + ((q.lon - (minO + maxO) / 2) * kx / span) * 260, y = 150 - ((q.lat - (minA + maxA) / 2) / span) * 260, f = q.v / max;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(4 + f * 7).toFixed(1)}" fill="hsl(${Math.round(f * 120)},75%,55%)" fill-opacity=".85"/>`;
    }).join('')}<text x="8" y="292" font-size="10" fill="#8fa894">North is up · about ${metres < 1000 ? Math.round(metres) + ' m' : (metres / 1000).toFixed(1) + ' km'} across</text></svg>`;
  }

  function html(d) {
    if (!d.samples) return '<div class="y-card"><div class="y-note">No saved counts match. Count some trees first; give each a block name to compare blocks.</div></div>';
    let h = `<div class="y-card"><div class="i-tiles">
      <div><b>${fmt(d.samples)}</b><span>samples</span></div>
      <div><b>${fmt(d.fruit)}</b><span>fruit / bunches</span></div>
      <div><b>${weight(d.kg)}</b><span>est. weight counted</span></div></div>`;
    if (d.oneCrop && price()) h += `<div style="margin-top:8px">Value of counted fruit at your price: <b>${fmt(d.kg * price())}</b></div>`;
    h += '<div class="y-note">Covers only the trees you counted. Use Block yield estimate to scale up to a whole block.</div></div>';

    const actions = d.blocks.flatMap(b => b.flags.filter(f => f.t !== 'sample').map(f => ({ b, f })));
    if (actions.length) h += `<div class="y-card"><div class="i-h">Needs attention</div>${actions.slice(0, 8).map(({ b, f }) =>
      `<div class="i-a"><i style="color:${FLAG[f.t][1]}">${FLAG[f.t][0]}</i><span><b>${esc(b.block)}</b> ${b.emoji} — ${f.msg}</span></div>`).join('')}</div>`;

    if (d.ripe && d.ripe.graded) h += `<div class="y-card"><div class="i-h">Ripeness across samples</div><div class="y-big">${Math.round(d.ripe.readyShare * 100)}% <span style="font-size:14px;color:var(--mute);font-weight:600">looks ready to pick</span></div>${Object.entries(d.ripe.counts).map(([k, v]) => `<div class="i-r"><span>${esc(k)}</span><b>${v}</b></div>`).join('')}<div class="y-note">Based on ${d.ripe.graded} graded. Ripeness is a beta reading: check by hand before harvesting.</div></div>`;

    h += `<div class="y-card"><div class="i-h">Blocks</div>${d.blocks.map(b => `<div class="i-b">
      <div class="i-r"><span><b>${esc(b.block)}</b> ${b.emoji} ${esc(b.crop)}</span><b>${b.mean.toFixed(1)}<small> /tree</small></b></div>
      <div class="y-note">${b.n} sample${b.n > 1 ? 's' : ''} · ${b.kgPerTree.toFixed(1)} kg/tree${b.cv == null ? '' : ' · varies ±' + Math.round(b.cv * 100) + '%'}${b.ripe.readyShare == null ? '' : ' · ' + Math.round(b.ripe.readyShare * 100) + '% ready'}</div>
      ${b.flags.filter(f => f.t === 'sample').map(f => `<div class="y-note">＋ ${f.msg}</div>`).join('')}</div>`).join('')}</div>`;

    if (d.oneCrop && d.trend.length > 1) h += `<div class="y-card"><div class="i-h">Average per tree, by day</div>${trendSvg(d.trend)}<div class="y-note">Days with different trees are not a like-for-like comparison.</div></div>`;
    if (d.points.length > 1) h += `<div class="y-card"><div class="i-h">Where you counted</div>${mapSvg(d.points)}</div>`;
    if (d.accuracy) h += `<div class="y-card"><div class="i-h">App accuracy on your trees</div><div class="i-r"><span>Average error against your hand counts</span><b>${Math.round(d.accuracy.err * 100)}%</b></div><div class="i-r"><span>Overall the app counts</span><b>${d.accuracy.bias >= 0 ? '+' : '−'}${Math.abs(Math.round(d.accuracy.bias * 100))}%</b></div><div class="y-note">From ${d.accuracy.n} sample${d.accuracy.n > 1 ? 's' : ''} with a real count.${d.accuracy.n < 10 ? ' Add more for a reliable figure.' : ''}</div></div>`;
    return h;
  }

  async function render() {
    await F.dbReady;
    const all = await F.DB.all(), crop = $('iCrop').value;
    data = compute(all, F.unitKg, { crop, days: +$('iDays').value });
    $('iPriceRow').style.display = crop ? '' : 'none';
    $('iPrice').value = price() || '';
    $('iOut').innerHTML = html(data);
  }

  async function open() {
    await F.dbReady;
    const kinds = [...new Set((await F.DB.all()).map(r => r.k))].filter(k => F.CROPS[k]);
    const keep = $('iCrop').value;
    $('iCrop').innerHTML = '<option value="">All crops</option>' + kinds.map(k => `<option value="${k}">${F.CROPS[k].emoji} ${F.CROPS[k].name}</option>`).join('');
    $('iCrop').value = kinds.includes(keep) ? keep : kinds.length === 1 ? kinds[0] : '';
    await render();
    F.show('s5');
  }

  const csvq = v => '"' + String(v ?? '').replace(/^(?=[=+@\t\r]|-(?!\d))/, "'").replace(/"/g, '""') + '"';
  function csv() {
    const rows = [['time', 'block', 'crop', 'app_count', 'true_count', 'est_weight_kg', 'ready', 'graded', 'median_width_cm', 'method', 'lat', 'lon']];
    for (const r of data.recs) {
      const p = ripeness([r]);
      rows.push([new Date(r.at).toISOString(), r.block || '', r.crop, r.total, r.expected ?? '', (countOf(r) * F.unitKg(r.k)).toFixed(2), p.graded ? p.ready : '', p.graded || '', r.size ? r.size.med.toFixed(1) : '', r.method, r.lat ?? '', r.lon ?? '']);
    }
    return rows.map(r => r.map(csvq).join(',')).join('\n');
  }
  function report() {
    const d = data, title = d.oneCrop ? F.CROPS[d.oneCrop].name : 'All crops';
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Harvest report</title>
<style>body{font:14px system-ui;margin:24px;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;text-align:left}</style>
<h1>Harvest report: ${esc(title)}</h1><p>${new Date().toLocaleString()}</p>
<p><b>${fmt(d.samples)}</b> samples · <b>${fmt(d.fruit)}</b> fruit or bunches · <b>${weight(d.kg)}</b> estimated weight of what was counted</p>
<table><tr><th>Block</th><th>Crop</th><th>Samples</th><th>Per tree</th><th>kg per tree</th><th>Ready</th><th>Notes</th></tr>${d.blocks.map(b => `<tr><td>${esc(b.block)}</td><td>${esc(b.crop)}</td><td>${b.n}</td><td>${b.mean.toFixed(1)}</td><td>${b.kgPerTree.toFixed(1)}</td><td>${b.ripe.readyShare == null ? '–' : Math.round(b.ripe.readyShare * 100) + '%'}</td><td>${b.flags.map(f => f.msg).join('; ')}</td></tr>`).join('')}</table>
<p>Counts and ripeness are estimates from photos. Hidden fruit is not included. Weights use the average unit weight entered in the app.</p>`;
  }

  $('openInsights').onclick = open;
  $('iBack').onclick = () => F.show('s1');
  $('iCrop').onchange = render;
  $('iDays').onchange = render;
  $('iPrice').addEventListener('change', () => { const k = 'price.' + $('iCrop').value, v = +$('iPrice').value; if (v > 0) localStorage.setItem(k, v); else localStorage.removeItem(k); render(); });
  $('iCsv').onclick = () => { if (data.samples) F.downloadText('harvest-data.csv', 'text/csv', csv()); };
  $('iReport').onclick = () => { if (data.samples) F.downloadText('harvest-report.html', 'text/html', report()); };
})(typeof window !== 'undefined' ? window : globalThis);
