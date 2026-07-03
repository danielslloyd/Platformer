// DOM overlays: dialog boxes, quizzes, and the map-fragment assembly puzzle.
// All UI is promise-based so the game scene can `await` the outcome.

let quizCache = {};

export async function loadQuizzes(era) {
  if (!quizCache[era]) {
    const res = await fetch(`data/quizzes/${era}.json`);
    quizCache[era] = await res.json();
  }
  return quizCache[era];
}

// quizRef is "era.key", e.g. "sumer.scribe"
export async function getQuiz(quizRef) {
  const [era, key] = quizRef.split('.');
  const data = await loadQuizzes(era);
  return data.quizzes[key];
}

function overlayRoot() {
  let el = document.getElementById('ui-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ui-overlay';
    document.body.appendChild(el);
  }
  return el;
}
export function uiOpen() { return !!overlayRoot().querySelector('.ui-backdrop'); }

function panel(html, cls = '') {
  const root = overlayRoot();
  const wrap = document.createElement('div');
  wrap.className = 'ui-backdrop';
  wrap.innerHTML = `<div class="ui-panel ${cls}">${html}</div>`;
  root.appendChild(wrap);
  return wrap;
}

// ---------------------------------------------------------------------------
export function showDialog(name, text, button = 'Close') {
  return new Promise(resolve => {
    const w = panel(`
      <div class="ui-name">${esc(name)}</div>
      <div class="ui-text">${text}</div>
      <div class="ui-actions"><button class="ui-btn" autofocus>${esc(button)}</button></div>`);
    w.querySelector('button').onclick = () => { w.remove(); resolve(); };
    w.querySelector('button').focus();
  });
}

// ---------------------------------------------------------------------------
// Quiz: multiple choice, one question at a time, explanation after each
// answer, pass if score >= passScore.
export function runQuiz(quiz, npcName = 'Quiz') {
  return new Promise(resolve => {
    let i = 0, score = 0;
    const w = panel('', 'ui-quiz');
    const p = w.querySelector('.ui-panel');

    const intro = () => {
      p.innerHTML = `
        <div class="ui-name">${esc(npcName)}</div>
        <div class="ui-title">${esc(quiz.title)}</div>
        <div class="ui-text">${quiz.intro || ''}</div>
        <div class="ui-sub">${quiz.questions.length} questions — answer ${quiz.passScore} correctly.</div>
        <div class="ui-actions"><button class="ui-btn">Begin</button></div>`;
      p.querySelector('button').onclick = question;
    };

    const question = () => {
      const q = quiz.questions[i];
      p.innerHTML = `
        <div class="ui-sub">Question ${i + 1} / ${quiz.questions.length} &nbsp;·&nbsp; Correct: ${score}</div>
        <div class="ui-title">${esc(q.q)}</div>
        <div class="ui-choices">${q.choices.map((c, j) => `<button class="ui-choice" data-j="${j}">${esc(c)}</button>`).join('')}</div>`;
      for (const b of p.querySelectorAll('.ui-choice')) {
        b.onclick = () => {
          const j = +b.dataset.j, ok = j === q.answer;
          if (ok) score++;
          for (const bb of p.querySelectorAll('.ui-choice')) {
            bb.disabled = true;
            if (+bb.dataset.j === q.answer) bb.classList.add('correct');
            else if (bb === b) bb.classList.add('wrong');
          }
          const div = document.createElement('div');
          div.className = 'ui-explain ' + (ok ? 'good' : 'bad');
          div.innerHTML = `<b>${ok ? 'Correct!' : 'Not quite.'}</b> ${esc(q.explain || '')}
            <div class="ui-actions"><button class="ui-btn">${i + 1 < quiz.questions.length ? 'Next' : 'Finish'}</button></div>`;
          p.appendChild(div);
          div.querySelector('button').onclick = () => { i++; i < quiz.questions.length ? question() : done(); };
        };
      }
    };

    const done = () => {
      const passed = score >= quiz.passScore;
      p.innerHTML = `
        <div class="ui-title">${passed ? '✔ You passed!' : '✘ Not yet…'}</div>
        <div class="ui-text">You answered ${score} of ${quiz.questions.length} correctly (needed ${quiz.passScore}).</div>
        ${passed && quiz.rewardText ? `<div class="ui-explain good">${quiz.rewardText}</div>` : ''}
        ${!passed ? `<div class="ui-sub">Talk to them again to retry — listen closely to the explanations.</div>` : ''}
        <div class="ui-actions"><button class="ui-btn">Close</button></div>`;
      p.querySelector('button').onclick = () => { w.remove(); resolve({ passed, score }); };
    };

    intro();
  });
}

// ---------------------------------------------------------------------------
// Map assembly: place the shuffled fragments in the right order, then answer
// the interpretation question to "read" the completed map.
export async function runAssembly(era, npcNameless = 'Ancient Map') {
  const data = await loadQuizzes(era);
  const map = data.map;
  const interpret = data.quizzes.interpret;
  const order = shuffle([0, 1, 2]);

  const placedOk = await new Promise(resolve => {
    const w = panel('', 'ui-assembly');
    const p = w.querySelector('.ui-panel');
    let slots = [null, null, null];

    const render = () => {
      p.innerHTML = `
        <div class="ui-title">${esc(map.title)}</div>
        <div class="ui-text">Arrange the fragments so the map reads correctly, left to right. Click a fragment to place it in the next empty slot.</div>
        <div class="ui-slots">${slots.map(s => `<div class="ui-slot">${s == null ? '' : pieceHtml(era, s, map)}</div>`).join('')}</div>
        <div class="ui-pieces">${order.filter(i => !slots.includes(i)).map(i => `<button class="ui-piece" data-i="${i}">${pieceHtml(era, i, map)}</button>`).join('')}</div>
        <div class="ui-actions">
          <button class="ui-btn ghost" data-act="reset">Reset</button>
          <button class="ui-btn" data-act="check" ${slots.includes(null) ? 'disabled' : ''}>Read the map</button>
        </div>`;
      for (const b of p.querySelectorAll('.ui-piece')) b.onclick = () => { slots[slots.indexOf(null)] = +b.dataset.i; render(); };
      p.querySelector('[data-act=reset]').onclick = () => { slots = [null, null, null]; render(); };
      p.querySelector('[data-act=check]').onclick = () => {
        if (slots.every((s, i) => s === i)) { w.remove(); resolve(true); }
        else {
          const msg = document.createElement('div');
          msg.className = 'ui-explain bad'; msg.textContent = 'The pieces don’t line up that way — the drawings should flow across the joins. Try another order.';
          p.appendChild(msg);
          slots = [null, null, null];
          setTimeout(render, 1600);
        }
      };
    };
    render();
  });
  if (!placedOk) return false;

  await showDialog(map.title, map.revealText, 'Interpret it…');
  const { passed } = await runQuiz(interpret, 'Reading the Map');
  return passed;
}

function pieceHtml(era, i, map) {
  return `<div class="piece-art" data-era="${era}" data-piece="${i}">${pieceSvg(era, i)}</div><div class="piece-label">${esc(map.pieces[i])}</div>`;
}

// A stylized map drawn as one continuous SVG, cropped per piece so the
// player can visually match the joins.
function pieceSvg(era, i) {
  const path = era === 'sumer'
    ? `<path d="M-10 90 C 60 60, 120 120, 200 80 S 320 60, 370 95" stroke="#4a7ba6" stroke-width="7" fill="none"/>
       <rect x="150" y="30" width="36" height="26" fill="#a06c3c"/><rect x="158" y="18" width="20" height="14" fill="#a06c3c"/>
       <circle cx="300" cy="55" r="9" fill="#b8412e"/><path d="M292 47 L308 63 M308 47 L292 63" stroke="#7c2a1c" stroke-width="4"/>
       <path d="M40 40 l14 22 h-28 z" fill="#c9a15c"/>`
    : `<path d="M-10 70 C 70 110, 140 40, 230 90 S 330 110, 370 70" stroke="#4a7ba6" stroke-width="7" fill="none"/>
       <path d="M60 45 l14 22 h-28 z" fill="#6b7f5a"/><path d="M95 45 l14 22 h-28 z" fill="#6b7f5a"/>
       <circle cx="190" cy="45" r="10" fill="none" stroke="#7c5a2a" stroke-width="4"/>
       <path d="M300 35 L320 55 M320 35 L300 55" stroke="#b8412e" stroke-width="5"/>`;
  return `<svg viewBox="${i * 120} 0 120 130" width="120" height="130" style="background:#e8dcb8;border-radius:4px">
    <g>${path}</g>
    <rect x="${i * 120}" y="0" width="120" height="130" fill="none" stroke="#a5946a" stroke-width="6" stroke-dasharray="5 6"/>
  </svg>`;
}

// ---------------------------------------------------------------------------
export function toast(text, ms = 2600) {
  const root = overlayRoot();
  const t = document.createElement('div');
  t.className = 'ui-toast';
  t.innerHTML = text;
  root.appendChild(t);
  setTimeout(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, ms);
}

function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
