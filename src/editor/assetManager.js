// Asset manager tab: browse the manifest, preview assets, import PNG
// overrides (stored in localStorage), and send assets to the generation queue.

import { getAsset, getManifest, getOverlay, setOverride, clearOverride } from '../shared/art.js';

const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); e.innerHTML = html; return e; };
let selectedId = null;

export function initAssetsTab(root) {
  root.innerHTML = '';

  const filterBox = el('fieldset', {}, '<legend>Filter</legend>');
  const search = el('input', { type: 'text', placeholder: 'search id / tags / era…' });
  filterBox.appendChild(search);
  root.appendChild(filterBox);

  const gridBox = el('fieldset', {}, '<legend>Assets</legend>');
  const grid = el('div', { id: 'assetGrid' });
  gridBox.appendChild(grid);
  root.appendChild(gridBox);

  const detail = el('fieldset', {}, '<legend>Selected asset</legend>');
  const detailBody = el('div');
  detail.appendChild(detailBody);
  root.appendChild(detail);

  const render = () => {
    const q = search.value.toLowerCase();
    grid.innerHTML = '';
    for (const a of getManifest().assets) {
      const hay = `${a.id} ${a.era} ${a.kind} ${(a.tags || []).join(' ')}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      const card = el('div', { className: 'asset-card' + (a.id === selectedId ? ' sel' : '') });
      const cv = el('canvas', { width: a.size[0], height: a.size[1] });
      cv.getContext('2d').drawImage(getAsset(a.id, a.size[0], a.size[1]), 0, 0);
      card.appendChild(cv);
      card.appendChild(el('div', { className: 'nm' }, a.id));
      if (getOverlay()[a.id]) card.appendChild(el('div', { className: 'ov' }, '● imported override'));
      card.onclick = () => { selectedId = a.id; render(); renderDetail(); };
      grid.appendChild(card);
    }
  };

  const renderDetail = () => {
    detailBody.innerHTML = '';
    const a = getManifest().assets.find(x => x.id === selectedId);
    if (!a) { detailBody.innerHTML = '<div class="note">Click an asset above.</div>'; return; }
    const overridden = !!getOverlay()[a.id];
    detailBody.appendChild(el('div', {}, `
      <div style="font-weight:600;color:#ffd25e">${a.id}</div>
      <div class="note">${a.desc || ''}</div>
      <div class="note">kind: <b>${a.kind}</b> · era: <b>${a.era}</b> · size: <b>${a.size.join('×')}</b> · tags: ${(a.tags || []).join(', ') || '—'}</div>
      <div class="note">source: ${overridden ? 'imported image (override)' : a.source.type === 'image' ? `image ${a.source.src}` : `procedural placeholder`}</div>`));
    const row = el('div', { className: 'btnrow', style: 'margin-top:8px' });

    const imp = el('button', { className: 'ebtn primary' }, 'Import PNG…');
    imp.onclick = () => {
      const inp = el('input', { type: 'file', accept: 'image/png,image/webp' });
      inp.onchange = () => {
        const f = inp.files[0]; if (!f) return;
        const r = new FileReader();
        r.onload = async () => { await setOverride(a.id, r.result); render(); renderDetail(); };
        r.readAsDataURL(f);
      };
      inp.click();
    };
    row.appendChild(imp);

    if (overridden) {
      const clr = el('button', { className: 'ebtn danger' }, 'Remove override');
      clr.onclick = () => { clearOverride(a.id); render(); renderDetail(); };
      row.appendChild(clr);
    }

    const gen = el('button', { className: 'ebtn' }, '✨ Queue for AI generation');
    gen.onclick = () => {
      window.dispatchEvent(new CustomEvent('gen:prefill', { detail: a }));
      document.querySelector('#tabs button[data-tab=gen]').click();
    };
    row.appendChild(gen);
    detailBody.appendChild(row);

    detailBody.appendChild(el('div', { className: 'note' },
      'Overrides live in this browser (localStorage) and apply to the game and editor immediately — great for testing generated art. To ship an asset for everyone, save the PNG into <b>data/assets/generated/</b> and set the manifest entry\'s source to <code>{"type":"image","src":"…"}</code> (the tools/gen pipeline does this automatically).'));
  };

  search.oninput = render;
  render();
  renderDetail();
}
