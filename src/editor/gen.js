// Generate tab: build structured art-generation requests from the era style
// guide, keep them in a queue, and export the queue for the tools/gen
// pipeline (which calls an actual image model and optionally has a vision
// model review the results).

const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); e.innerHTML = html; return e; };
const QKEY = 'platformer.genQueue';

let styleGuide = null;
let form = { assetId: '', kind: 'tile', era: 'neolithic', w: 32, h: 32, desc: '' };

export async function initGenTab(root) {
  styleGuide = await (await fetch('data/assets/styleguide.json')).json();
  root.innerHTML = '';

  // --- request form ---
  const f = el('fieldset', {}, '<legend>New generation request</legend>');
  const add = (label, input) => { f.appendChild(el('label', { className: 'field' }, label)); f.appendChild(input); return input; };

  const idI = add('Asset id (matches manifest, or a new id)', el('input', { type: 'text', placeholder: 'e.g. sumer.pot-stack' }));
  const kindI = add('Kind', sel(['tile', 'sprite', 'npc', 'decor', 'parallax', 'icon']));
  const eraI = add('Era', sel(Object.keys(styleGuide.eras)));
  const sizeRow = el('div', { className: 'btnrow' });
  const wI = el('input', { type: 'number', value: 32, style: 'width:70px' });
  const hI = el('input', { type: 'number', value: 32, style: 'width:70px' });
  sizeRow.append(wI, el('span', { className: 'note' }, '×'), hI);
  f.appendChild(el('label', { className: 'field' }, 'Size (px)'));
  f.appendChild(sizeRow);
  const descI = add('What is it? (one or two sentences)', el('textarea', { rows: 3, placeholder: 'A stack of clay storage pots with rope netting…' }));

  f.appendChild(el('label', { className: 'field' }, 'Prompt preview (auto-built from the style guide)'));
  const preview = el('div', { className: 'mono' });
  f.appendChild(preview);

  const refresh = () => {
    form = { assetId: idI.value, kind: kindI.value, era: eraI.value, w: +wI.value, h: +hI.value, desc: descI.value };
    preview.textContent = buildPrompt(form, styleGuide);
  };
  for (const i of [idI, kindI, eraI, wI, hI, descI]) i.oninput = i.onchange = refresh;
  refresh();

  const addBtn = el('button', { className: 'ebtn primary', style: 'margin-top:8px' }, '＋ Add to queue');
  addBtn.onclick = () => {
    if (!form.assetId || !form.desc) return alert('Give the request an asset id and a description.');
    const q = loadQueue();
    q.push({
      id: `req-${Date.now()}`, assetId: form.assetId, kind: form.kind, era: form.era,
      size: [form.w, form.h], desc: form.desc, prompt: buildPrompt(form, styleGuide),
      status: 'pending', createdAt: new Date().toISOString(),
    });
    saveQueue(q); renderQueue();
  };
  f.appendChild(addBtn);
  root.appendChild(f);

  // --- queue ---
  const qBox = el('fieldset', {}, '<legend>Request queue</legend>');
  const qList = el('div');
  qBox.appendChild(qList);
  const qBtns = el('div', { className: 'btnrow' });
  const exp = el('button', { className: 'ebtn primary' }, '⬇ Export requests.json');
  exp.onclick = () => {
    const blob = new Blob([JSON.stringify({ version: 1, requests: loadQueue() }, null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'requests.json' });
    a.click();
  };
  const clr = el('button', { className: 'ebtn danger' }, 'Clear queue');
  clr.onclick = () => { if (confirm('Clear all requests?')) { saveQueue([]); renderQueue(); } };
  qBtns.append(exp, clr);
  qBox.appendChild(qBtns);
  qBox.appendChild(el('div', { className: 'note' },
    `Export the queue to <b>data/assets/requests.json</b>, then run
     <code>node tools/gen/generate.mjs</code>. The pipeline calls your configured
     image model adapter for each request, post-processes the PNG, optionally has a
     vision model (Claude) score it against the style guide, writes it to
     <b>data/assets/generated/</b>, and updates the manifest. See <b>tools/gen/README.md</b>.`));
  root.appendChild(qBox);

  const renderQueue = () => {
    const q = loadQueue();
    qList.innerHTML = q.length ? '' : '<div class="note">Queue is empty.</div>';
    q.forEach((r, i) => {
      const item = el('div', { className: 'queue-item' }, `
        <span class="qi-id">${r.assetId}</span> · ${r.kind} · ${r.era} · ${r.size.join('×')}px<br>
        <span class="note">${r.desc}</span>`);
      const rm = el('button', { className: 'ebtn danger', style: 'margin-top:4px' }, 'remove');
      rm.onclick = () => { const qq = loadQueue(); qq.splice(i, 1); saveQueue(qq); renderQueue(); };
      item.appendChild(rm);
      qList.appendChild(item);
    });
  };
  renderQueue();

  // prefill from the asset manager tab
  addEventListener('gen:prefill', e => {
    const a = e.detail;
    idI.value = a.id; kindI.value = a.kind === 'icon' ? 'icon' : a.kind;
    eraI.value = styleGuide.eras[a.era] ? a.era : 'neolithic';
    wI.value = a.size[0]; hI.value = a.size[1];
    descI.value = a.desc || '';
    refresh();
  });
}

function sel(options) {
  const s = el('select');
  for (const o of options) s.appendChild(el('option', { value: o }, o));
  return s;
}

function loadQueue() { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { return []; } }
function saveQueue(q) { localStorage.setItem(QKEY, JSON.stringify(q)); }

// The single source of truth for prompt construction lives in
// tools/gen/prompt.mjs for the pipeline; this mirrors it for live preview.
export function buildPrompt(form, sg) {
  const era = sg.eras[form.era] || {};
  const kindRules = {
    tile: 'Seamlessly tileable 32x32 terrain tile (tile both axes unless it is a platform edge).',
    sprite: 'Single game object sprite, centered, transparent background.',
    npc: 'Standing character sprite, full body, facing slightly left, transparent background.',
    decor: 'Background prop, transparent background, sits on the ground line at the bottom edge.',
    parallax: 'Horizontally tileable background strip; muted colors and soft contrast so gameplay reads in front of it.',
    icon: 'Bold, simple UI icon readable at 24x24, transparent background.',
  };
  return [
    `${sg.global.style}.`,
    `Subject: ${form.desc || '(describe the asset)'}`,
    `Type: ${form.kind} — ${kindRules[form.kind] || ''}`,
    `Output size: ${form.w}x${form.h} pixels (render larger, downscale cleanly).`,
    `Era: ${era.mood || form.era}.`,
    `Palette (stay close to): ${(era.palette || []).join(', ')}.`,
    `Era motifs that may appear: ${(era.motifs || []).join(', ')}.`,
    `Hard rules: ${sg.global.rules.join('; ')}.`,
  ].join('\n');
}
