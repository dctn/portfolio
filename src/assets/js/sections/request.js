// 06 Request — owner: fit+request worker.
// Listens to brief:update / brief:clear (from fit and query) and shows them as attachments; hiring is the default type.
// Nothing opens on its own: Compile → preview → the visitor clicks "Open in my mail app" (openMail) or copies the text.
// If request.json → send.url is set, "Send to his inbox" also posts it to his Google Apps Script (tools/apps-script/Code.gs).
import { radios } from '../ui.js';

export default function init(ctx) {
  const { section, data, $, h, fill, on, setStatus, reduced, smooth, openMail, pad2 } = ctx;
  if (!section) return;
  const D = data.request, M = D.mail;
  const form = $('#rq-form', section);
  const name = $('#rq-name', section), email = $('#rq-email', section), forIn = $('#rq-for', section), msg = $('#rq-msg', section);
  const err = $('#rq-err', section), out = $('#rq-out', section), pre = $('#rq-pre', section), st = $('#rq-st', section);
  const cards = $('#rq-cards', section), attBox = $('#rq-att', section), copyBtn = $('#rq-copy', section);

  const now = new Date();
  const id = D.idPrefix + (Date.now() % 46656).toString(36).toUpperCase().padStart(3, '0') + pad2(now.getSeconds());
  const filed = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' + now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  $('#rq-id', section).textContent = id;

  let type = 'hire', picked = false, touched = false, compiled = false, autoFor = '';
  const atts = new Map();   // from → detail (newest per sender)

  /* ---------- type ---------- */
  function setType(v) {
    type = v;
    $('#rq-for-line', section).hidden = v === 'hello';
    $('#rq-for-k', section).textContent = D.forK[v];
    forIn.placeholder = D.forPh[v];
    $('#rq-msg-k', section).textContent = D.msgK[v];
    msg.placeholder = D.msgPh[v];
    if (v !== 'hello') prefill();
    edited();
  }
  const typeR = radios($('#rq-type', section), (v) => { picked = true; touched = true; setType(v); });

  /* ---------- attachments ---------- */
  function prefill() {
    // fill the role / for field from the newest matching attachment, but never overwrite what the visitor typed
    const src = atts.get('fit') && atts.get('fit').mode === type ? atts.get('fit') : (atts.get('query') && atts.get('query').mode === type ? atts.get('query') : null);
    const val = src ? (src.from === 'fit' ? src.title : (src.role || '')) : '';
    if (!val) { if (autoFor && forIn.value === autoFor) { forIn.value = ''; autoFor = ''; } return; }
    if (!forIn.value.trim() || forIn.value === autoFor) { forIn.value = val; autoFor = val; }
  }
  const MAX = 6;
  function card(d, isNew) {
    const lines = d.lines || [];
    const shown = lines.slice(0, MAX);
    const x = h('button', { type: 'button', class: 'rq-x mono', 'aria-label': fill(D.attRemove, { title: d.title }) }, D.attRemoveT);
    x.addEventListener('click', () => {
      atts.delete(d.from); renderAtt(); edited();
      const next = $('.rq-x', cards); (next || attBox).focus();
    });
    return h('li', { class: 'rq-card' + (isNew ? ' rq-in' : ''), 'data-from': d.from },
      h('div', { class: 'rq-card-top' }, h('span', { class: 'label' }, D.attFrom[d.from] || d.from), x),
      h('p', { class: 'rq-card-t' }, d.title),
      lines.length ? h('ul', { class: 'rq-card-l mono' }, shown.map((l) => h('li', {}, l)),
        lines.length > MAX ? h('li', { class: 'dim' }, fill(D.attMore, { n: lines.length - MAX })) : null) : null);
  }
  function renderAtt(fresh) {
    const list = [...atts.values()];
    $('.rq-empty', attBox).hidden = list.length > 0;
    cards.replaceChildren(...list.map((d) => card(d, fresh === d.from && !reduced())));
  }

  on('brief:update', (d) => {
    if (!d || !d.from) return;
    const isNew = !atts.has(d.from);
    atts.set(d.from, d);
    if (!picked && d.mode && d.mode !== type && D.types.some((t) => t.v === d.mode)) { typeR.set(d.mode); setType(d.mode); }
    else prefill();
    renderAtt(isNew ? d.from : null); edited();
    if (d.go) {
      section.scrollIntoView({ behavior: smooth(), block: 'start' });
      const f = () => name.focus({ preventScroll: true });
      if (reduced()) f(); else setTimeout(f, 700);
    }
  });
  on('brief:clear', (d) => {
    if (!d || !atts.has(d.from)) return;
    atts.delete(d.from);
    if (forIn.value === autoFor) { forIn.value = ''; autoFor = ''; prefill(); }
    renderAtt(); edited();
  });

  /* ---------- compile ---------- */
  const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  function validate(show) {
    const errs = [];
    const bad = [];
    if (!name.value.trim()) { errs.push(D.err.name); bad.push(name); }
    if (!okEmail(email.value.trim())) { errs.push(D.err.email); bad.push(email); }
    if (show) {
      [name, email].forEach((f) => (bad.includes(f) ? f.setAttribute('aria-invalid', 'true') : f.removeAttribute('aria-invalid')));
      err.textContent = errs.length ? D.err.prefix + errs.join(' · ') : '';
      if (bad[0]) bad[0].focus();
    }
    return !errs.length;
  }
  const pad = (k) => (k + ' '.repeat(11)).slice(0, 11);
  function text() {
    const K = M.keys;
    const L = [fill(M.head, { id }), pad(K.filed) + filed, pad(K.type) + M.typeWords[type], pad(K.from) + `${name.value.trim()} <${email.value.trim()}>`];
    if (type !== 'hello' && forIn.value.trim()) L.push(pad(K.for[type]) + forIn.value.trim());
    if (msg.value.trim()) msg.value.trim().split(/\r?\n/).forEach((l, i) => L.push(pad(i ? '' : K.msg[type]) + l));
    const list = [...atts.values()];
    list.forEach((d, i) => {
      L.push(pad(i ? '' : K.att) + `${D.attFrom[d.from] || d.from}: ${d.title}`);
      (d.lines || []).forEach((l) => L.push(pad('') + '- ' + l));
    });
    return L.join('\n');
  }
  function subject() {
    const what = (type !== 'hello' && forIn.value.trim()) || M.whatDefault[type];
    return fill(M.subject[type], { what, name: name.value.trim() });
  }
  function paint() { pre.textContent = text(); }

  function edited() {
    if (compiled) {
      if (validate(false)) paint();
      else { compiled = false; out.hidden = true; st.textContent = D.draft; }
    }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault(); touched = true;
    if (!validate(true)) return;
    compiled = true; paint(); out.hidden = false; st.textContent = D.compiled;
    if (!reduced()) { out.classList.remove('rq-in'); void out.offsetWidth; out.classList.add('rq-in'); }
    out.scrollIntoView({ behavior: smooth(), block: 'nearest' });
  });
  [name, email, forIn, msg].forEach((f) => f.addEventListener('input', () => {
    touched = true;
    if (f.getAttribute('aria-invalid') && (f === name ? f.value.trim() : okEmail(f.value.trim()))) f.removeAttribute('aria-invalid');
    edited();
  }));

  // the only hand-off to the mail app: built and opened from this click, never before
  $('#rq-open', section).addEventListener('click', () => {
    if (!compiled || !validate(true)) return;
    openMail(`mailto:${M.to}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(text())}`);
  });
  // Send: posts the compiled request to his Google Apps Script Web app (send.url), which mails it to him with the
  // visitor's address as Reply-To. Only on this click; the button is only rendered when send.url is set.
  const sendBtn = $('#rq-send', section), sentEl = $('#rq-sent', section), S = D.send;
  let sending = false, sentFor = '';
  if (sendBtn && sentEl && S && S.url) sendBtn.addEventListener('click', async () => {
    if (sending || !compiled || !validate(true)) return;
    const body = text();
    if (sentFor === body) return;                       // same text already delivered: never send it twice
    if ($('#rq-bot', section).checked) return;          // bots tick the hidden box: send nothing
    sending = true; sendBtn.disabled = true; sentEl.classList.remove('bad'); sentEl.textContent = S.sending;
    try {
      // URL-encoded form body and no custom headers = a "simple" request, so the browser sends no CORS preflight
      // (Apps Script can't answer one). Apps Script replies with a redirect to googleusercontent.com that carries
      // Access-Control-Allow-Origin: *, so the JSON { ok, error } is readable here.
      const fields = new URLSearchParams({ name: name.value.trim(), email: email.value.trim(), subject: subject(), message: body, botcheck: '' });
      const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined;
      const r = await fetch(S.url, { method: 'POST', body: fields, signal });
      const j = await r.json();
      if (!j || j.ok !== true) throw new Error((j && j.error) || 'not ok');
      sentFor = body; sentEl.textContent = fill(S.sent, { email: email.value.trim() }); st.textContent = S.st;
    } catch (er) {
      // network error, CORS block, timeout, non-JSON reply or { ok: false }: point to the mail app / copy buttons
      sentEl.classList.add('bad'); sentEl.textContent = S.fail;
    } finally { sending = false; sendBtn.disabled = false; }
  });

  let copyT = 0;
  copyBtn.addEventListener('click', async () => {
    const t = pre.textContent;
    try { await navigator.clipboard.writeText(t); copyBtn.textContent = D.copied; }
    catch (er) { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copyBtn.textContent = D.copyFail; }
    clearTimeout(copyT); copyT = setTimeout(() => { copyBtn.textContent = D.copy; }, 2400);
  });

  setStatus('request', () => {
    const w = M.typeWords[type];
    if (compiled) return fill(D.status.done, { type: w, id });
    return touched || atts.size ? fill(D.status.draft, { type: w }) : D.status.idle;
  });

  setType('hire'); renderAtt();
}
