// 05 Videos: autoplay through the making (holds offscreen / hidden tab / step hover+focus / Pause), loops topics,
// steps and topics reachable by click, tap and keyboard; links captured; desktop/phone × light/dark + reduced motion.
// Run: SITE_DIR=_site-videos OUT_SUB=videos node tests/videos.mjs
import { serve, launch, newPage, overflow, shot, shotEl, home, test, run, assert, noErrors, DESKTOP, PHONE, SITE } from './lib.mjs';
import fs from 'node:fs';
import path from 'node:path';

// ONLY=<part of a test name> runs just those tests
const only = (n, f) => (!process.env.ONLY || n.includes(process.env.ONLY)) && test(n, f);
const S = await serve(4523); const B = await launch();
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const D = JSON.parse(fs.readFileSync(path.resolve(SITE, '..', 'src/_data/videos.json'), 'utf8'));
const nS = D.steps.length, nT = D.topics.length, MAXHOLD = Math.max(...D.steps.map((s) => s.hold));
const idx = (k) => D.steps.findIndex((s) => s.k === k);

const stage = (page) => page.$eval('#videos-frame', (f) => f.dataset.stage);
const topicT = (page) => page.$eval('#videos .vf-topic-t', (n) => n.textContent);
// scroll the frame into view and wait until the section has seen it (a focus scroll may still be settling, so retry)
const toFrame = async (page) => {
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => document.getElementById('videos-frame').scrollIntoView({ block: 'center', behavior: 'instant' }));
    const ok = await page.waitForFunction(() => !(document.getElementById('videos-frame').dataset.held || '').includes('off'), null, { timeout: 800 }).then(() => true, () => false);
    if (ok) return;
  }
  throw new Error('frame never came into view');
};
const toTop = (page) => page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
const press = (page, device, sel) => (device === PHONE ? page.tap(sel) : page.click(sel));
const away = (page) => page.mouse.move(5, 300);
/** the stage stays put for longer than any hold */
async function staysPut(page, why) {
  const a = await stage(page), ta = await topicT(page);
  await page.waitForTimeout(MAXHOLD + 900);
  assert(await stage(page) === a && await topicT(page) === ta, `${why}: moved from ${a} to ${await stage(page)}`);
}
/** the stage moves on within one hold */
async function moves(page, why) {
  const a = await stage(page), ta = await topicT(page);
  await page.waitForFunction(([a, ta]) => document.getElementById('videos-frame').dataset.stage !== a || document.querySelector('#videos .vf-topic-t').textContent !== ta, [a, ta], { timeout: MAXHOLD + 1500 })
    .catch(async () => { throw new Error(`${why}: did not advance from ${a} (held: ${await page.$eval('#videos-frame', (f) => f.dataset.held)})`); });
}

only('content rules in the built HTML', async () => {
  const at = html.indexOf('id="videos"');
  const sec = html.slice(at, html.indexOf('</section>', at));
  assert(sec.includes('100+'), '100+ missing');
  assert(/youtube\.com\/@stranger_talkies_tech/.test(sec) && /instagram\.com\/stranger_talkies_/.test(sec), 'channel links missing');
  assert(!/<img|<video|<iframe|youtube\.com\/embed|ytimg/i.test(sec), 'no images, video or embeds allowed');
  assert(!/\b(19|20)\d\d\b/.test(sec.replace(/viewBox="[^"]*"/g, '').replace(/1080 × 1920/g, '')), 'no dates allowed');
  assert(!/\bviews?\b/i.test(sec), 'no view counts');
  assert(sec.includes(D.frame.subK), 'sample subtitle label missing');
  for (const s of D.steps) assert(sec.includes(s.t), 'step missing: ' + s.t);
  assert(!/Adarna/i.test(sec), 'Adarna appears');
});

for (const device of [DESKTOP, PHONE]) for (const theme of ['light', 'dark']) {
  const tag = `${device.name}-${theme}`;
  only(`${tag}: autoplay, pause, offscreen, hidden tab, steps, topics, links`, async () => {
    const { page, ctx, errors, captured } = await newPage(B, { device, theme });
    await home(page, S.url);
    // 1. offscreen at load: waits at step 01
    assert(await stage(page) === 'idea', 'starts at 01');
    await staysPut(page, 'played before it was seen');
    // 2. in view: plays by itself
    await toFrame(page); await away(page);
    await moves(page, 'autoplay'); await moves(page, 'autoplay 2');
    assert(await page.$eval('#videos .videos-play-t', (n) => n.textContent) === D.ctrl.pause, 'Pause shown while playing');
    // 3. Pause holds it, Play resumes
    await press(page, device, '#videos .videos-play');
    assert(await page.$eval('#videos .videos-play-t', (n) => n.textContent) === D.ctrl.play, 'Play shown while paused');
    await staysPut(page, 'Pause');
    // while paused: step through every step with the Next arrow and photograph each one
    await page.locator('#videos .videos-chips .chip[data-t="0"]').click(); await away(page);
    assert(await stage(page) === 'idea' && await topicT(page) === D.topics[0].t, 'chip → topic 01 step 01');
    await page.waitForTimeout(600);
    await shotEl(page, '#videos .videos-stage', `${tag}-01-idea`);
    for (let i = 1; i < nS; i++) {
      await press(page, device, '#videos .videos-next');
      await page.waitForTimeout(650);
      assert(await stage(page) === D.steps[i].k, `next → ${D.steps[i].k}, got ${await stage(page)}`);
      if (theme === 'light' || [1, 3, 5, 9].includes(i)) await shotEl(page, '#videos .videos-stage', `${tag}-${String(i + 1).padStart(2, '0')}-${D.steps[i].k}`);
    }
    assert((await page.$eval('#videos-live', (n) => n.textContent)).includes(D.steps[nS - 1].t), 'live region announces a visitor step');
    await press(page, device, '#videos .videos-prev'); assert(await stage(page) === D.steps[nS - 2].k, 'back');
    // tap the frame = Play again (like a video), and it continues from there
    await press(page, device, '#videos-frame'); await away(page);
    assert(await page.$eval('#videos .videos-play-t', (n) => n.textContent) === D.ctrl.pause, 'frame tap → playing');
    await moves(page, 'resume from the frame');
    assert(await stage(page) === 'post', 'continued from the step it was on');
    // 4. after "posted" it loops to the next real topic
    await moves(page, 'loop');
    assert(await stage(page) === 'idea' && await topicT(page) === D.topics[1].t, `loops to topic 02, got ${await stage(page)} / ${await topicT(page)}`);
    // 5. offscreen holds it; back in view it carries on
    await toTop(page); await page.waitForTimeout(300);
    assert(await page.$eval('#videos-frame', (f) => f.classList.contains('is-paused')), 'paused offscreen');
    await staysPut(page, 'offscreen');
    await toFrame(page); await away(page); await moves(page, 'back in view');
    // 6. hidden tab holds it
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await staysPut(page, 'hidden tab');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await moves(page, 'tab visible again');
    // 7. desktop: hovering a step holds it; a clicked step plays on from there once the pointer leaves
    if (device === DESKTOP) {
      const b = '#videos .videos-steps button[data-i="5"]';
      await page.hover(b); await page.click(b);
      assert(await stage(page) === 'edit', 'click a step');
      assert(await page.$eval(b, (x) => x.getAttribute('aria-current')) === 'step', 'aria-current');
      await staysPut(page, 'hovering a step');
      await away(page);
      await moves(page, 'after hover'); assert(await stage(page) === D.steps[6].k, 'continues from the clicked step');
      await page.click('#videos .videos-play');
      await page.click(b); await away(page); await page.waitForTimeout(2600);
      await shotEl(page, '#videos', `${tag}-section`);
    } else {
      // phone: the arrows jump, then it plays on
      await press(page, device, '#videos .videos-next'); const at = await stage(page);
      await away(page); await moves(page, 'phone after arrow'); assert(idx(await stage(page)) === (idx(at) + 1) % nS, 'continues from the arrowed step');
      await press(page, device, '#videos .videos-play');
      await page.locator('#videos .videos-chips .chip[data-t="0"]').click();
      for (let i = 0; i < idx('edit'); i++) await press(page, device, '#videos .videos-next');
      await page.waitForTimeout(700);
      await shot(page, `${tag}-frame-view`);
      await page.evaluate(() => document.querySelector('#videos .sec-head').scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForTimeout(900); await shot(page, `${tag}-section-top`);
      await page.evaluate(() => document.querySelector('#videos .videos-topics').scrollIntoView({ block: 'end', behavior: 'instant' }));
      await page.waitForTimeout(600); await shot(page, `${tag}-section-bottom`);
    }
    // 8. every real topic by chip
    for (let t = 0; t < nT; t++) {
      await page.locator(`#videos .videos-chips .chip[data-t="${t}"]`).click();
      assert(await topicT(page) === D.topics[t].t && await stage(page) === 'idea', 'chip topic ' + t);
      assert(await page.$eval(`#videos .videos-chips .chip[data-t="${t}"]`, (x) => x.getAttribute('aria-pressed')) === 'true', 'chip pressed ' + t);
      assert(await page.$$eval('#videos .vf-words .w', (ws) => ws.map((w) => w.textContent).join(' ')) === D.topics[t].sub, 'subtitle words ' + t);
    }
    // 9. channel links are real <a> and are captured, never opened
    for (const a of await page.$$('#videos .videos-links a')) await a.click();
    const c = await captured();
    assert(c.filter((x) => /youtube|instagram/.test(x.url)).length === 2, 'links captured: ' + JSON.stringify(c));
    const o = await overflow(page); assert(!o.length, 'overflow: ' + o.join(', '));
    if (device === PHONE) {
      const small = await page.$$eval('#videos button, #videos a', (els) => els.filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [e.className || e.tagName, Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 44 || h < 44));
      assert(!small.length, 'small tap targets: ' + JSON.stringify(small));
    }
    noErrors(errors, tag); await ctx.close();
  });
}

only('keyboard: Pause button, frame Enter/Space/arrows, focus on a step holds playback', async () => {
  const { page, ctx, errors } = await newPage(B, { device: DESKTOP, theme: 'light' });
  await home(page, S.url); await toFrame(page); await away(page);
  await page.focus('#videos .videos-play'); await page.keyboard.press('Enter');
  assert(await page.$eval('#videos .videos-play-t', (n) => n.textContent) === D.ctrl.play, 'Enter on Pause pauses');
  await page.keyboard.press('Space');
  assert(await page.$eval('#videos .videos-play-t', (n) => n.textContent) === D.ctrl.pause, 'Space plays again');
  await page.focus('#videos-frame');
  await page.keyboard.press('Enter'); assert(await page.$eval('#videos .videos-play-t', (n) => n.textContent) === D.ctrl.play, 'Enter on frame pauses');
  const a = idx(await stage(page));
  await page.keyboard.press('ArrowRight'); assert(idx(await stage(page)) === (a + 1) % nS || await stage(page) === 'idea', '→ next');
  await page.keyboard.press('ArrowLeft'); assert(idx(await stage(page)) === a, '← back');
  const ring = await page.$eval('#videos-frame', (b) => getComputedStyle(b).outlineStyle);
  assert(ring !== 'none', 'focus ring on the frame');
  await page.keyboard.press('Space'); // play
  await page.focus('#videos .videos-steps button[data-i="8"]'); await page.keyboard.press('Enter');
  assert(await stage(page) === 'render', 'run sheet via keyboard');
  await staysPut(page, 'focused step');
  await page.focus('#videos .videos-chips .chip[data-t="4"]');
  assert(!(await page.$eval('#videos-frame', (f) => f.dataset.held)).includes('step'), 'focus left the steps: released');
  await toFrame(page);
  await moves(page, 'focus left the steps');
  await page.keyboard.press('Enter');
  assert(await topicT(page) === D.topics[4].t, 'chip via keyboard');
  noErrors(errors, 'keyboard'); await ctx.close();
});

for (const device of [DESKTOP, PHONE]) {
  only(`${device.name} reduced motion: no autoplay, static final state, steps still reachable`, async () => {
    const { page, ctx, errors } = await newPage(B, { device, theme: 'dark', reduced: true });
    await home(page, S.url); await toFrame(page); await away(page);
    assert(await stage(page) === 'post', 'reduced starts at the final state');
    await staysPut(page, 'reduced autoplay');
    const anim = await page.$$eval('#videos-frame *', (els) => els.filter((e) => getComputedStyle(e).animationName !== 'none').length);
    assert(anim === 0, anim + ' animated elements under reduced motion');
    assert(await page.$eval('#videos .videos-play', (b) => b.hidden), 'no Play button when nothing plays');
    await shotEl(page, '#videos .videos-stage', `${device.name}-reduced-post`);
    await press(page, device, '#videos .videos-prev'); assert(await stage(page) === D.steps[nS - 2].k, 'Back under reduced');
    await press(page, device, '#videos-frame'); assert(await stage(page) === 'post', 'frame steps under reduced');
    await staysPut(page, 'reduced after a tap');
    const o = await overflow(page); assert(!o.length, 'overflow: ' + o.join(', '));
    noErrors(errors, 'reduced'); await ctx.close();
  });
}

only('no JS: the section still reads', async () => {
  const ctx = await B.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  await ctx.route((u) => !/^https?:\/\/127\.0\.0\.1:/.test(u.href), (r) => r.abort());
  const page = await ctx.newPage(); await page.goto(S.url + '?noloader');
  const t = await page.$eval('#videos', (n) => n.innerText);
  for (const s of D.steps) assert(t.includes(s.t), 'no-js step ' + s.t);
  await shotEl(page, '#videos .videos-grid', 'nojs-desktop');
  await ctx.close();
});

await run(); await B.close(); await S.close();
