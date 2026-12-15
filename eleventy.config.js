// Eleventy 3 config. Every visible word lives in src/_data/*.json; templates render it to real HTML,
// and the same data is inlined as JSON for the scripts (one source of truth).
export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ 'src/assets': 'assets' });
  eleventyConfig.addWatchTarget('src/assets/');

  // JSON for <script type="application/json">: escape "<" so no string can close the tag.
  eleventyConfig.addFilter('json', (v) => JSON.stringify(v).replace(/</g, '\\u003c'));
  // pretty JSON (model card's JSON view), HTML-escaped by Nunjucks autoescape
  eleventyConfig.addFilter('pretty', (v) => JSON.stringify(v, null, 2));
  // model card as a plain JSON document (03 Model card → JSON view); built from card.json, no new text
  eleventyConfig.addFilter('modelCard', (c, site) => {
    const o = {};
    for (const r of c.rows) {
      if (r.list === 'experience') o[r.k] = c.experience.map((e) => ({ org: e.org, role: e.role, when: e.when, did: e.items.map((i) => i.t) }));
      else if (r.list === 'roles') o[r.k] = c.roles.map((x) => x.t);
      else if (r.list === 'projects') o[r.k] = Object.fromEntries(c.plainWork.map((w) => [w.t, w.v]));
      else if (r.list === 'skills') o[r.k] = Object.fromEntries(c.skills.map((s) => [s.k, s.v]));
      else o[r.k] = r.v;
    }
    o.links = Object.fromEntries(site.recruiterLinks.map((k) => [k, site.links[k].plain]));
    o.email = site.email;
    return JSON.stringify(o, null, 2);
  });
  eleventyConfig.addFilter('pad2', (n) => String(n).padStart(2, '0'));
  // {name} style placeholders in strings
  eleventyConfig.addFilter('fill', (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && k in o ? o[k] : m)));
  eleventyConfig.addFilter('byIds', (items, ids) => ids.map((id) => items.find((i) => i.id === id)).filter(Boolean));
  eleventyConfig.addFilter('where', (items, key, val) => items.filter((i) => i[key] === val));

  return {
    dir: { input: 'src', includes: '_includes', data: '_data', output: '_site' },
    pathPrefix: '/portfolio/',
    templateFormats: ['njk', 'md'],
    htmlTemplateEngine: 'njk',
    markdownTemplateEngine: 'njk',
  };
}
