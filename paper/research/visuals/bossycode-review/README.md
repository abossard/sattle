# BossyCode review diagrams

The `.mmd` files are the editable sources. The `.svg` files are generated
outputs; do not edit them by hand.

Regenerate every diagram from this directory:

```bash
npx --yes @mermaid-js/mermaid-cli \
  --puppeteerConfigFile puppeteer.json \
  -c mermaid.json -b transparent -i review-map.mmd -o review-map.svg

npx --yes @mermaid-js/mermaid-cli \
  --puppeteerConfigFile puppeteer.json \
  -c mermaid.json -b transparent \
  -i live-recovery-sequence.mmd -o live-recovery-sequence.svg

npx --yes @mermaid-js/mermaid-cli \
  --puppeteerConfigFile puppeteer.json \
  -c mermaid.json -b transparent \
  -i activation-sequence.mmd -o activation-sequence.svg
```

`puppeteer.json` selects the local Chrome binary used for generation.
