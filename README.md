# H. Maheswara — portfolio

Live at https://dctn.github.io/portfolio/

Built with Eleventy, plain JavaScript and canvas. Site text lives in `src/_data/*.json`.

```
npm install
npm run dev      # http://localhost:4500/portfolio/
npm run build    # output in _site/
npm test         # browser tests (needs Microsoft Edge) + content check
```

Pushing to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).
The previous site is kept on the `old-site` branch and the `v1-old-site` tag.
