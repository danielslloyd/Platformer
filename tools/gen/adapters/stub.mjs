// Stub adapter: generates a deterministic placeholder image locally so the
// whole pipeline can be exercised with no API key. Swap via GEN_ADAPTER.

export async function generate(req /*, prompt */) {
  const [w, h] = req.size;
  const rgba = Buffer.alloc(w * h * 4);
  // seed from asset id
  let s = 0;
  for (const ch of req.assetId) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const base = [80 + rnd() * 120, 70 + rnd() * 100, 50 + rnd() * 90];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const blotch = Math.sin(x * 0.4 + s % 7) * Math.cos(y * 0.35) * 22;
      const edge = x < 2 || y < 2 || x >= w - 2 || y >= h - 2 ? -50 : 0;
      rgba[i] = clamp(base[0] + blotch + edge);
      rgba[i + 1] = clamp(base[1] + blotch + edge);
      rgba[i + 2] = clamp(base[2] + blotch + edge);
      rgba[i + 3] = 255;
    }
  }
  return { rgba, width: w, height: h };
}
const clamp = v => Math.max(0, Math.min(255, v | 0));
