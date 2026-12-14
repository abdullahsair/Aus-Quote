/**
 * Smart offline natural-language roster & command parser.
 * Supports:
 * - Time ranges: "4 to 10 pm", "4. To 10 pm", "6am to 6pm", "0600 to 1800"
 * - Automatic Day (06:00-18:00) / Night (18:00-06:00) splitting on weekdays
 * - Day keywords: Monday-Friday, Saturday, Sunday, Public holiday, OT150/200/250
 * - Margin ("15% margin") & GST ("add GST" / "no GST")
 */

function parseTimeToken(raw, fallbackMeridiem = null) {
  const cleaned = raw.trim().toLowerCase().replace(/\./g, ':').replace(/:$/, '');
  const match = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const mins = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = match[3] || fallbackMeridiem;

  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;

  // Handle 24-hour 4-digit format like 0600, 1800 if no meridiem
  if (!meridiem && raw.trim().length === 4 && /^\d{4}$/.test(raw.trim())) {
    hours = parseInt(raw.trim().slice(0, 2), 10);
    const m = parseInt(raw.trim().slice(2, 4), 10);
    return hours + m / 60;
  }

  return hours + mins / 60;
}

function extractTimeRange(text) {
  // Matches: "4. To 10 pm", "4pm to 10pm", "6am - 6pm", "0600 to 1800"
  const rangeRegex =
    /(\d{1,2}(?:[.:]\d{2})?\.?\s*(?:am|pm)?|\d{4})\s*(?:to|-|–)\s*(\d{1,2}(?:[.:]\d{2})?\.?\s*(?:am|pm)?|\d{4})/i;
  const m = text.match(rangeRegex);
  if (!m) return null;

  const endMeridiemMatch = m[2].match(/(am|pm)/i);
  const endMeridiem = endMeridiemMatch ? endMeridiemMatch[1].toLowerCase() : null;

  let start = parseTimeToken(m[1], endMeridiem);
  let end = parseTimeToken(m[2], null);

  if (start === null || end === null) return null;

  // If start > end (e.g. "6pm to 6am"), it crosses midnight
  if (end <= start) end += 24;

  return { start, end };
}

function splitWeekdayHours(start, end) {
  let dayHours = 0;
  let nightHours = 0;

  // Step in 15-minute (0.25h) increments for exact splitting
  for (let t = start; t < end; t += 0.25) {
    const hourOfDay = t % 24;
    if (hourOfDay >= 6 && hourOfDay < 18) {
      dayHours += 0.25;
    } else {
      nightHours += 0.25;
    }
  }

  return {
    dayHours: Number(dayHours.toFixed(2)),
    nightHours: Number(nightHours.toFixed(2)),
  };
}

export function parseRosterCommand(input) {
  const text = (input || '').toLowerCase();
  const updates = {};
  const notes = [];
  let margin = null;
  let addGst = null;

  // Margin command
  const marginMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*margin|margin\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*%/);
  if (marginMatch) {
    const val = parseFloat(marginMatch[1] || marginMatch[2]);
    if (Number.isFinite(val) && val >= 0 && val <= 200) {
      margin = val;
      notes.push(`Margin ${val}%`);
    }
  }

  // GST command
  if (/\badd\s*gst\b|\binclude\s*gst\b|\bwith\s*gst\b/.test(text)) {
    addGst = true;
    notes.push('GST included');
  } else if (/\bno\s*gst\b|\bexclude\s*gst\b|\bex\s*gst\b/.test(text)) {
    addGst = false;
    notes.push('GST excluded');
  }

  const globalGuardsMatch = text.match(/(\d+)\s*(?:security\s*)?(?:guards?|officers?|staff|x\b)/);
  const defaultGuards = globalGuardsMatch ? parseInt(globalGuardsMatch[1], 10) : 1;

  const globalHoursMatch = text.match(/(\d+(?:[:.]\d+)?)\s*(?:hrs?|hours?)/);
  const defaultHours = globalHoursMatch ? globalHoursMatch[1] : '8';

  const lines = text.split(/\n|;/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const lineGuardsMatch = trimmed.match(/(\d+)\s*(?:security\s*)?(?:guards?|officers?|staff|x\b)/);
    const guards = lineGuardsMatch ? parseInt(lineGuardsMatch[1], 10) : defaultGuards;
    const timeRange = extractTimeRange(trimmed);

    const isSat = /\bsat(?:urday)?\b/.test(trimmed);
    const isSun = /\bsun(?:day)?\b/.test(trimmed);
    const isPH = /\b(?:public\s*holiday|ph|wa\s*holiday)\b/.test(trimmed);
    const isOT150 = /\b(?:ot\s*150|overtime\s*150|150%)\b/.test(trimmed);
    const isOT200 = /\b(?:ot\s*200|overtime\s*200|200%)\b/.test(trimmed);
    const isOT250 = /\b(?:ot\s*250|overtime\s*250|250%)\b/.test(trimmed);

    if (timeRange) {
      const totalHrs = Number((timeRange.end - timeRange.start).toFixed(2));
      if (isSat) {
        updates.saturday = { guards, hours: String(totalHrs) };
        notes.push(`Saturday: ${guards} guard(s) × ${totalHrs}h`);
      } else if (isSun) {
        updates.sunday = { guards, hours: String(totalHrs) };
        notes.push(`Sunday: ${guards} guard(s) × ${totalHrs}h`);
      } else if (isPH) {
        updates.public_holiday = { guards, hours: String(totalHrs) };
        notes.push(`Public holiday: ${guards} guard(s) × ${totalHrs}h`);
      } else {
        // Default to weekday Day (06:00-18:00) / Night (18:00-06:00) split
        const { dayHours, nightHours } = splitWeekdayHours(timeRange.start, timeRange.end);
        if (dayHours > 0) {
          updates.mf_day = { guards, hours: String(dayHours) };
        }
        if (nightHours > 0) {
          updates.mf_night = { guards, hours: String(nightHours) };
        }
        notes.push(
          `Split (${guards} guard${guards > 1 ? 's' : ''}): ${dayHours}h Day + ${nightHours}h Night`
        );
      }
      continue;
    }

    // Fallback keyword-based matching (when explicit hours like "12 hours" are given)
    const lineHoursMatch = trimmed.match(/(\d+(?:[:.]\d+)?)\s*(?:hrs?|hours?)/);
    const hours = lineHoursMatch ? lineHoursMatch[1] : defaultHours;

    if (isSat) updates.saturday = { guards, hours };
    if (isSun) updates.sunday = { guards, hours };
    if (isPH) updates.public_holiday = { guards, hours };
    if (isOT150) updates.ot_150 = { guards, hours };
    if (isOT200) updates.ot_200 = { guards, hours };
    if (isOT250) updates.ot_250 = { guards, hours };
    if (/(?:mon(?:day)?\s*(?:to|-)\s*fri(?:day)?|weekday|m-f)[^.\n]*?day|day\s*shift/.test(trimmed)) {
      updates.mf_day = { guards, hours };
    }
    if (/(?:mon(?:day)?\s*(?:to|-)\s*fri(?:day)?|weekday|m-f)[^.\n]*?night|night\s*shift/.test(trimmed)) {
      updates.mf_night = { guards, hours };
    }
  }

  return {
    updates,
    margin,
    addGst,
    notes,
    matchedCount: Object.keys(updates).length + (margin !== null ? 1 : 0) + (addGst !== null ? 1 : 0),
  };
}
