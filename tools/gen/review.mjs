// Vision-model review pass: sends the generated PNG to Claude and asks it to
// score the asset against the style guide. Requires ANTHROPIC_API_KEY.

import { buildReviewPrompt } from './prompt.mjs';

export async function reviewAsset(pngBuffer, req, styleGuide) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null; // review is optional
  const model = process.env.REVIEW_MODEL || 'claude-sonnet-5';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model, max_tokens: 400,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: pngBuffer.toString('base64') } },
          { type: 'text', text: buildReviewPrompt(req, styleGuide) },
        ],
      }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const msg = await res.json();
  const text = msg.content.find(b => b.type === 'text')?.text || '';
  const json = text.match(/\{[\s\S]*\}/);
  if (!json) return { overall: 0, notes: `unparseable review: ${text.slice(0, 200)}`, accept: false };
  try { return JSON.parse(json[0]); }
  catch { return { overall: 0, notes: 'review JSON parse failed', accept: false }; }
}
