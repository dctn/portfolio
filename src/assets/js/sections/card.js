// 03 Model card: Card ⇄ JSON view. The JSON is server-rendered; JS only shows it and tints the keys.
import { radios } from '../ui.js';
export default function init({ section, $, esc, setStatus, data }) {
  if (!section) return;
  const seg = $('.mc-view', section), cardEl = $('#mc-card', section), json = $('#mc-json', section);
  json.innerHTML = esc(json.textContent).replace(/^(\s*)(&quot;[^&]+?&quot;)(:)/gm, '$1<span class="k">$2</span>$3');
  seg.hidden = false;
  radios(seg, (v) => { cardEl.hidden = v !== 'card'; json.hidden = v !== 'json'; });
  setStatus('card', () => data.site.status.card);
}
