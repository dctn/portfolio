// 05 Videos: a drawn 9:16 frame of how one reel gets made.
// Plays through the real steps by itself once the section is in view (each step held long enough to read),
// then moves to the next real topic and loops. Pause/Play is always visible; tapping the frame also toggles it.
// It holds while offscreen, while the tab is hidden, and while the visitor hovers or focuses a step.
// Clicking a step (or Back/Next, or arrow keys on the frame) jumps there and playback continues from it.
// Reduced motion: no autoplay, the final "posted" state, every step still reachable, nothing moves.
export default function init(ctx) {
  const { section, data, $, $$, h, fill, pad2, setStatus, reduced } = ctx;
  if (!section) return;
  const D = data.videos, F = D.frame, S = D.steps, T = D.topics, nS = S.length, nT = T.length;
  const RM = reduced();

  const frame = $('#videos-frame', section);
  const prev = $('.videos-prev', section), next = $('.videos-next', section);
  const play = $('.videos-play', section), playT = $('.videos-play-t', section);
  const posT = $('.videos-pos-t', section), ticks = $$('.videos-ticks i', section);
  const nowN = $('.videos-now-n', section), nowW = $('.videos-now .videos-who', section), nowT = $('.videos-now-t', section), nowS = $('.videos-now-s', section);
  const list = $('.videos-steps', section), stepBtns = $$('.videos-steps button', section), chips = $$('.videos-chips .chip', section);
  const live = $('#videos-live', section);
  const q = (s) => $(s, frame);
  const words = q('.vf-words'), tc = q('.vf-tc'), card = q('.vf-card'), stamp = q('.vf-stamp'), prog = q('.vf-prog i');

  let step = nS - 1, topic = 0;

  /* ---------- per-topic drawing: subtitle words + timeline lanes (seeded, so a topic always looks the same) ---------- */
  function buildTopic() {
    const tp = T[topic];
    q('.vf-topic-i').textContent = fill(F.topic, { i: pad2(topic + 1), n: pad2(nT) });
    q('.vf-topic-t').textContent = tp.t;
    q('.vf-idea-t').textContent = tp.t;
    words.replaceChildren(...tp.sub.split(' ').flatMap((w, k) => [h('span', { class: 'w', style: '--k:' + k }, w), ' ']));
    chips.forEach((c, i) => c.setAttribute('aria-pressed', String(i === topic)));

    let seed = 7 + topic * 131 + tp.t.length;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const lane = (k) => { const L = q(`[data-lane="${k}"]`); L.replaceChildren(); return L; };
    // style as a string: custom properties (--l1 …) can't be set through Object.assign(el.style)
    const css = (o) => Object.entries(o).map(([k, v]) => k + ':' + v).join(';');
    const block = (L, cls, a, w, extra = {}) => L.append(h('i', { class: cls, style: css({ left: a + '%', width: w + '%', ...extra }) }));

    // cam: takes in recording order; drops (retakes, silences) vanish at the edit and the keeps close up
    const cam = lane('cam'); let x = 0, packed = 0; const pieces = [];
    while (x < 99) { const w = Math.min(7 + rnd() * 12, 100 - x); pieces.push({ x, w, drop: pieces.length % 3 === 1 }); x += w; }
    pieces.forEach((p) => {
      block(cam, p.drop ? 'drop' : 'keep', p.x, p.w - 0.8, { '--l1': packed + '%', '--w1': p.drop ? '0%' : (p.w - 0.8) + '%' });
      if (!p.drop) packed += p.w;
    });
    const len = packed; // edited length as a share of the raw take
    const cut = lane('cut');
    block(cut, 'br', len * (0.14 + rnd() * 0.06), len * 0.15);
    block(cut, 'mg', len * (0.44 + rnd() * 0.06), len * 0.1);
    block(cut, 'br', len * (0.7 + rnd() * 0.05), len * 0.13);
    const subs = lane('subs'); const nw = tp.sub.split(' ').length, sw = (len - 4) / nw;
    for (let i = 0; i < nw; i++) block(subs, 'sb', 2 + i * sw, sw - 1.2, { 'transition-delay': i * 50 + 'ms' });
    const voice = lane('voice'), music = lane('music');
    for (let i = 0; i < 44; i++) {
      const raw = 0.15 + rnd() * 0.85, clean = 0.45 + rnd() * 0.4, noise = rnd() < 0.22;
      voice.append(h('i', { style: css({ '--r': (noise ? 0.12 + rnd() * 0.1 : raw).toFixed(3), '--c': noise ? 0.06 : clean.toFixed(3) }) }));
      music.append(h('i', { style: css({ '--m': (0.25 + 0.18 * Math.sin(i / 3) + rnd() * 0.12).toFixed(3) }) }));
    }
    q('.vf-tl').style.setProperty('--len', len.toFixed(1));
  }

  /* ---------- playback: one hold timer that can be held and resumed mid-step ---------- */
  const holds = { user: RM, off: true, hidden: document.hidden, step: false };  // off: not seen yet
  let timer = 0, remain = 0, t0 = 0, recMs = 0, raf = 0, rafT = 0;
  const held = () => Object.values(holds).some(Boolean);
  const holdFor = () => S[step].hold || 2000;

  function arm() {
    clearTimeout(timer); timer = 0;
    if (held() || RM) return;
    t0 = performance.now();
    timer = setTimeout(() => { remain = 0; advance(); }, remain);
  }
  function sync() {
    const was = frame.classList.contains('is-paused');
    const now = held() || RM;
    if (now && !was && timer) { clearTimeout(timer); timer = 0; remain = Math.max(0, remain - (performance.now() - t0)); }
    frame.classList.toggle('is-paused', now);
    frame.dataset.held = Object.keys(holds).filter((k) => holds[k]).join(' ');
    if (!now) frame.classList.remove('still');
    if (!now && (was || !timer)) arm();
    // the button shows the visitor's own choice
    play.dataset.state = holds.user ? 'paused' : 'playing';
    playT.textContent = holds.user ? D.ctrl.play : D.ctrl.pause;
    play.setAttribute('aria-label', holds.user ? D.ctrl.playAria : D.ctrl.pauseAria);
    q('.vf-hint').textContent = RM ? F.hintStep : holds.user ? F.hintPlay : F.hintPause;
    frameLabel();
  }
  const hold = (k, v) => { if (holds[k] === v) return; holds[k] = v; sync(); };

  // REC timecode: counts only while the recording step plays
  function recTick(now) {
    if (!frame.classList.contains('is-paused')) recMs += now - rafT;
    rafT = now;
    tc.textContent = '00:' + pad2(Math.min(59, Math.floor(recMs / 1000)));
    raf = requestAnimationFrame(recTick);
  }

  function frameLabel() {
    const s = S[step];
    frame.setAttribute('aria-label', fill(F.aria, { i: pad2(step + 1), n: pad2(nS), stage: s.stage, action: RM ? F.actStep : holds.user ? F.actPlay : F.actPause }));
  }

  /* ---------- show a step ---------- */
  function go(i, { announce = false } = {}) {
    step = Math.max(0, Math.min(nS - 1, i));
    const s = S[step];
    frame.dataset.stage = s.k;
    // shown while held (paused, offscreen, a step hovered): the step's finished still, no entry motion
    frame.classList.toggle('still', held() || RM);
    S.forEach((x, j) => frame.classList.toggle('s-' + x.k, j <= step));
    q('.vf-step').textContent = `${pad2(step + 1)} · ${s.stage}`;
    stamp.textContent = s.stamp || '';
    card.replaceChildren(...(s.card || []).map((l) => h('span', {}, l)));
    prev.setAttribute('aria-disabled', String(step === 0 && topic === 0 && RM));
    posT.textContent = fill(D.ctrl.pos, { i: pad2(step + 1), n: pad2(nS) });
    ticks.forEach((t, j) => { t.classList.toggle('on', j <= step); t.classList.toggle('cur', j === step); });
    stepBtns.forEach((b, j) => { if (j === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.classList.toggle('done', j < step); });
    nowN.textContent = pad2(step + 1); nowW.dataset.who = s.who; nowW.textContent = D.legend[s.who];
    nowT.textContent = s.t; nowS.textContent = s.s;
    frameLabel();
    // only what the visitor asked for is announced; autoplay stays quiet for screen readers
    if (announce) live.textContent = fill(D.live, { i: step + 1, n: nS, who: D.whoLong[s.who], t: s.t, s: s.s });

    // restart the hold bar and the hold timer
    frame.style.setProperty('--hold', holdFor() + 'ms');
    prog.classList.remove('run'); void prog.offsetWidth; prog.classList.add('run');
    cancelAnimationFrame(raf); recMs = 0; tc.textContent = '00:00';
    if (s.k === 'rec' && !RM) { rafT = performance.now(); raf = requestAnimationFrame(recTick); }
    // subtitle words light up one by one (CSS, so a pause freezes them too)
    words.classList.remove('run'); void words.offsetWidth;
    if (s.k === 'subs' && !RM) words.classList.add('run');
    remain = holdFor(); clearTimeout(timer); timer = 0; arm();
  }

  function advance() {
    if (step === nS - 1) { topic = (topic + 1) % nT; buildTopic(); go(0); }
    else go(step + 1);
  }
  function back() {
    if (step > 0) return go(step - 1, { announce: true });
    if (RM && topic === 0) return;
    topic = (topic - 1 + nT) % nT; buildTopic(); go(nS - 1, { announce: true });
  }
  function forward() {
    if (step === nS - 1) { topic = (topic + 1) % nT; buildTopic(); go(0, { announce: true }); }
    else go(step + 1, { announce: true });
  }

  /* ---------- input ---------- */
  play.addEventListener('click', () => hold('user', !holds.user));
  frame.addEventListener('click', () => { if (!RM) hold('user', !holds.user); else forward(); });
  frame.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); forward(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); back(); }
  });
  next.addEventListener('click', forward);
  prev.addEventListener('click', () => { if (prev.getAttribute('aria-disabled') !== 'true') back(); });
  stepBtns.forEach((b) => b.addEventListener('click', () => go(+b.dataset.i, { announce: true })));
  chips.forEach((c) => c.addEventListener('click', () => { topic = +c.dataset.t; buildTopic(); go(0, { announce: true }); }));

  // hold while a step is hovered or focused; playback continues from wherever the visitor left it
  list.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch' && e.target.closest('button')) hold('step', true); });
  // (keyboard focus only: a mouse click also focuses the button, and that must not hold it forever)
  const kbFocus = () => !!list.querySelector(':focus-visible');
  list.addEventListener('pointerleave', () => { if (!kbFocus()) hold('step', false); });
  list.addEventListener('focusin', () => { if (kbFocus()) hold('step', true); });
  list.addEventListener('focusout', (e) => { if (!list.contains(e.relatedTarget) && !list.matches(':hover')) hold('step', false); });

  // hold offscreen (starts the first time the frame is in view) and while the tab is hidden
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => hold('off', !es[0].isIntersecting), { threshold: 0.35 }).observe(frame);
  else hold('off', false);
  document.addEventListener('visibilitychange', () => hold('hidden', document.hidden));

  setStatus('videos', () => fill(D.status, { topic: T[topic].t, i: pad2(step + 1), n: pad2(nS), stage: S[step].stage.toLowerCase() }));

  if (RM) play.hidden = true;
  buildTopic();
  // reduced motion: the finished reel, still and readable; otherwise step 01, waiting to be seen
  go(RM ? nS - 1 : 0);
  sync();
  section.classList.add('videos-ready');
}
