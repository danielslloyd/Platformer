// Prompt construction for asset generation. Single source of truth for the
// pipeline; src/editor/gen.js mirrors this for live preview in the editor.

export function buildPrompt(req, styleGuide) {
  const era = styleGuide.eras[req.era] || {};
  const kindRules = {
    tile: 'Seamlessly tileable 32x32 terrain tile (tile both axes unless it is a platform edge).',
    sprite: 'Single game object sprite, centered, transparent background.',
    npc: 'Standing character sprite, full body, facing slightly left, transparent background.',
    decor: 'Background prop, transparent background, sits on the ground line at the bottom edge.',
    parallax: 'Horizontally tileable background strip; muted colors and soft contrast so gameplay reads in front of it.',
    icon: 'Bold, simple UI icon readable at 24x24, transparent background.',
  };
  const [w, h] = req.size;
  return [
    `${styleGuide.global.style}.`,
    `Subject: ${req.desc}`,
    `Type: ${req.kind} — ${kindRules[req.kind] || ''}`,
    `Output size: ${w}x${h} pixels (render larger, downscale cleanly).`,
    `Era: ${era.mood || req.era}.`,
    `Palette (stay close to): ${(era.palette || []).join(', ')}.`,
    `Era motifs that may appear: ${(era.motifs || []).join(', ')}.`,
    `Hard rules: ${styleGuide.global.rules.join('; ')}.`,
  ].join('\n');
}

// Prompt for the vision-model review pass.
export function buildReviewPrompt(req, styleGuide) {
  const era = styleGuide.eras[req.era] || {};
  return `You are the art director for a 16-bit educational platformer styled after Pitfall: The Mayan Adventure.
Review the attached generated asset against this brief and answer in strict JSON.

Brief:
- asset id: ${req.assetId} (${req.kind}, era: ${req.era}, ${req.size.join('x')}px)
- subject: ${req.desc}
- era palette: ${(era.palette || []).join(', ')}
- era mood: ${era.mood || ''}
- hard rules: ${styleGuide.global.rules.join('; ')}

Score each 0-10 and give one-line notes:
{"subject": n, "palette": n, "readability": n, "tileability": n, "overall": n, "notes": "…", "accept": true|false}
"accept" should be true only if the asset is usable in-game as-is (overall >= 7).`;
}
