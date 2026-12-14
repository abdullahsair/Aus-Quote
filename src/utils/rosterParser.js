/**
 * Offline natural-language roster & command parser.
 * Parses pasted shift descriptions (guards, hours, weekdays, weekends, public holidays, margin, GST).
 */

export function parseRosterCommand(input) {
  const text = (input || '').toLowerCase();
  const updates = {};
  let margin = null;
  let addGst = null;

  // Check margin command e.g. "8% margin" or "margin 15%"
  const marginMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*margin|margin\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*%/);
  if (marginMatch) {
    const val = parseFloat(marginMatch[1] || marginMatch[2]);
    if (Number.isFinite(val) && val >= 0 && val <= 200) {
      margin = val;
    }
  }

  // Check GST command
  if (/\badd\s*gst\b|\binclude\s*gst\b|\bwith\s*gst\b/.test(text)) {
    addGst = true;
  } else if (/\bno\s*gst\b|\bexclude\s*gst\b|\bex\s*gst\b/.test(text)) {
    addGst = false;
  }

  // Extract default guards & hours if mentioned globally
  const globalGuardsMatch = text.match(/(\d+)\s*(?:guards?|officers?|staff)/);
  const defaultGuards = globalGuardsMatch ? parseInt(globalGuardsMatch[1], 10) : 1;

  const globalHoursMatch = text.match(/(\d+(?:[:.]\d+)?)\s*(?:hrs?|hours?)/);
  const defaultHours = globalHoursMatch ? globalHoursMatch[1] : '8';

  // Match specific shift lines or keywords
  const rules = [
    { id: 'mf_day', pattern: /(?:mon(?:day)?\s*(?:to|-)\s*fri(?:day)?|weekday|m-f)[^.\n]*?day|day\s*shift/ },
    { id: 'mf_night', pattern: /(?:mon(?:day)?\s*(?:to|-)\s*fri(?:day)?|weekday|m-f)[^.\n]*?night|night\s*shift/ },
    { id: 'saturday', pattern: /\bsat(?:urday)?\b/ },
    { id: 'sunday', pattern: /\bsun(?:day)?\b/ },
    { id: 'public_holiday', pattern: /\b(?:public\s*holiday|ph|wa\s*holiday)\b/ },
    { id: 'ot_150', pattern: /\b(?:ot\s*150|overtime\s*150|150%)\b/ },
    { id: 'ot_200', pattern: /\b(?:ot\s*200|overtime\s*200|200%)\b/ },
    { id: 'ot_250', pattern: /\b(?:ot\s*250|overtime\s*250|250%)\b/ },
  ];

  const lines = text.split(/\n|;/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const lineGuards = trimmed.match(/(\d+)\s*(?:guards?|officers?|x\b)/);
    const lineHours = trimmed.match(/(\d+(?:[:.]\d+)?)\s*(?:hrs?|hours?)/);

    for (const rule of rules) {
      if (rule.pattern.test(trimmed)) {
        updates[rule.id] = {
          guards: lineGuards ? parseInt(lineGuards[1], 10) : defaultGuards,
          hours: lineHours ? lineHours[1] : defaultHours,
        };
      }
    }
  }

  return {
    updates,
    margin,
    addGst,
    matchedCount: Object.keys(updates).length + (margin !== null ? 1 : 0) + (addGst !== null ? 1 : 0),
  };
}
