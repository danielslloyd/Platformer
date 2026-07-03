// OpenAI Images adapter (gpt-image-1). Requires OPENAI_API_KEY.
// Any image model with an HTTP API can be wrapped the same way: take the
// request + prompt, return { png: Buffer } or { rgba, width, height }.

export async function generate(req, prompt) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY not set (or use GEN_ADAPTER=stub)');
  const [w, h] = req.size;
  // gpt-image-1 supports fixed sizes; render big, downscale later if you add
  // a resize step — pixel art survives nearest-neighbour downscaling well.
  const size = w > h ? '1536x1024' : h > w ? '1024x1536' : '1024x1024';
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: 'gpt-image-1', prompt, size, background: 'transparent', output_format: 'png' }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return { png: Buffer.from(data.data[0].b64_json, 'base64') };
}
