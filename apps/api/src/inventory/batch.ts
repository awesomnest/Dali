/** Confidence is carried with the recorded quantity; an estimate includes its uncertainty. */
export type Confidence = 'exact' | 'estimated' | 'unknown';
export type BatchSafety = 'expired' | 'unverifiable' | 'within-window';

/**
 * A timestamp is an instant with an explicit UTC offset. Check the calendar
 * separately because Date.parse normalizes some invalid dates.
 */
function instant(value: unknown): number {
  if (typeof value !== 'string') throw new RangeError('Invalid timestamp');
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) throw new RangeError('Timestamp requires a date, time and offset');
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month - 1, day);
  if (year < 1 || calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day ||
      hour > 23 || minute > 59 || second > 59 ||
      (zone !== 'Z' && (Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4, 6)) > 59))) {
    throw new RangeError('Invalid timestamp');
  }
  const result = Date.parse(value);
  if (!Number.isFinite(result)) throw new RangeError('Invalid timestamp');
  return result;
}

export function validateConfidence(confidence: unknown, uncertainty: unknown): asserts confidence is Confidence {
  if (confidence !== 'exact' && confidence !== 'estimated' && confidence !== 'unknown') {
    throw new RangeError('Invalid confidence');
  }
  if (typeof uncertainty !== 'string' || uncertainty.length > 2000 || /[\u0000-\u001f]/u.test(uncertainty)) {
    throw new RangeError('Invalid uncertainty');
  }
  if (confidence === 'estimated' && !uncertainty.trim()) throw new RangeError('Estimated quantities require uncertainty');
}

/** Validate that the declared use window does not precede preparation. */
export function validateBatchDates(preparedAt: string, consumeBy: string | null, now: Date = new Date()): void {
  const prepared = instant(preparedAt);
  if (!Number.isFinite(now.getTime()) || prepared > now.getTime()) throw new RangeError('Invalid preparation time');
  if (consumeBy !== null && instant(consumeBy) < prepared) throw new RangeError('Use window precedes preparation');
}

/** A recorded window is an indication, not an assurance of food safety. */
export function batchSafety(preparedAt: string, consumeBy: string | null, now: Date = new Date()): BatchSafety {
  try {
    validateBatchDates(preparedAt, consumeBy, now);
    if (consumeBy === null) return 'unverifiable';
    return now.getTime() >= instant(consumeBy) ? 'expired' : 'within-window';
  } catch {
    return 'unverifiable';
  }
}

/** Use integer millionths for exact comparison and arithmetic without rounding. */
export function batchAmount(value: string): bigint {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/.test(value)) {
    throw new RangeError('Invalid batch quantity');
  }
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'));
}
