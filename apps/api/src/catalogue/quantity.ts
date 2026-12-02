/** Exact rational arithmetic keeps rounding at the requested output boundary. */
interface Rational { numerator: bigint; denominator: bigint }
export type Unit = 'g' | 'kg' | 'ml' | 'l' | 'piece';
export type Rounding = 'half-up' | 'down' | 'up';
export interface Estimate { value: string; uncertainty: string }
export interface ConversionContext {
  pieceWeightGrams?: Estimate;
  densityGramsPerMl?: Estimate;
}
export interface ConversionResult {
  value: string;
  unit: Unit;
  approximate: boolean;
  uncertainty: string[];
}

function decimal(value: string): Rational {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test(value)) {
    throw new RangeError('Expected a non-negative decimal with at most six fractional digits');
  }
  const [whole, fraction = ''] = value.split('.');
  return { numerator: BigInt(whole + fraction), denominator: 10n ** BigInt(fraction.length) };
}
function multiply(left: Rational, right: Rational): Rational {
  return { numerator: left.numerator * right.numerator, denominator: left.denominator * right.denominator };
}
function divide(left: Rational, right: Rational): Rational {
  if (right.numerator === 0n) throw new RangeError('A conversion factor must be positive');
  return { numerator: left.numerator * right.denominator, denominator: left.denominator * right.numerator };
}
function format(value: Rational, precision: number, rounding: Rounding): string {
  if (!Number.isInteger(precision) || precision < 0 || precision > 6) throw new RangeError('Invalid precision');
  if (!['half-up', 'up', 'down'].includes(rounding)) throw new RangeError('Invalid rounding');
  const scale = 10n ** BigInt(precision);
  const scaled = value.numerator * scale;
  let quotient = scaled / value.denominator;
  const remainder = scaled % value.denominator;
  if ((rounding === 'up' && remainder > 0n) || (rounding === 'half-up' && remainder * 2n >= value.denominator)) quotient++;
  if (!precision) return quotient.toString();
  const digits = quotient.toString().padStart(precision + 1, '0');
  return `${digits.slice(0, -precision)}.${digits.slice(-precision)}`;
}
function estimate(value: Estimate | undefined, label: string): Rational {
  if (!value || typeof value.uncertainty !== 'string' || !value.uncertainty.trim()) {
    throw new RangeError(`${label} requires an estimate and uncertainty`);
  }
  const parsed = decimal(value.value);
  if (parsed.numerator === 0n) throw new RangeError(`${label} must be positive`);
  return parsed;
}
const dimensions: Record<Unit, 'mass' | 'volume' | 'count'> = {
  g: 'mass', kg: 'mass', ml: 'volume', l: 'volume', piece: 'count',
};
const factors: Record<Unit, Rational> = {
  g: { numerator: 1n, denominator: 1n }, kg: { numerator: 1000n, denominator: 1n },
  ml: { numerator: 1n, denominator: 1n }, l: { numerator: 1000n, denominator: 1n },
  piece: { numerator: 1n, denominator: 1n },
};

/** Values in context are ingredient-specific, including household corrections. */
export function convertQuantity(
  quantity: string, from: Unit, to: Unit, options: { precision: number; rounding: Rounding; context?: ConversionContext },
): ConversionResult {
  if (!Object.hasOwn(dimensions, from) || !Object.hasOwn(dimensions, to)) throw new RangeError('Unknown unit');
  let amount = multiply(decimal(quantity), factors[from]);
  const uncertainty: string[] = [];
  const context = options.context ?? {};
  let dimension = dimensions[from];
  const target = dimensions[to];
  if (dimension === 'count' && target !== 'count') {
    amount = multiply(amount, estimate(context.pieceWeightGrams, 'Piece weight'));
    uncertainty.push(context.pieceWeightGrams!.uncertainty);
    dimension = 'mass';
  }
  if (dimension === 'volume' && target !== 'volume') {
    amount = multiply(amount, estimate(context.densityGramsPerMl, 'Density'));
    uncertainty.push(context.densityGramsPerMl!.uncertainty);
    dimension = 'mass';
  }
  if (dimension === 'mass' && target === 'volume') {
    amount = divide(amount, estimate(context.densityGramsPerMl, 'Density'));
    uncertainty.push(context.densityGramsPerMl!.uncertainty);
    dimension = 'volume';
  }
  if (dimension === 'mass' && target === 'count') {
    amount = divide(amount, estimate(context.pieceWeightGrams, 'Piece weight'));
    uncertainty.push(context.pieceWeightGrams!.uncertainty);
    dimension = 'count';
  }
  if (dimension !== target) throw new RangeError('Incompatible units');
  return { value: format(divide(amount, factors[to]), options.precision, options.rounding), unit: to, approximate: uncertainty.length > 0, uncertainty };
}

/** Yield is a fraction of the incoming weight. Apply edible and cooked yields separately. */
export function applyYield(
  quantity: string, yieldFactor: Estimate, options: { precision: number; rounding: Rounding },
): Omit<ConversionResult, 'unit'> {
  const factor = estimate(yieldFactor, 'Yield');
  if (factor.numerator > factor.denominator) throw new RangeError('Yield must not exceed one');
  return { value: format(multiply(decimal(quantity), factor), options.precision, options.rounding), approximate: true, uncertainty: [yieldFactor.uncertainty] };
}

export type Scaling = { mode: 'linear' } | { mode: 'nonlinear'; note: string; overrideQuantity: string };
/** Nonlinear lines require an explicitly selected quantity for the requested portions. */
export function scaleQuantity(
  quantity: string, basePortions: string, targetPortions: string, scaling: Scaling,
  options: { precision: number; rounding: Rounding },
): { value: string; scaling: Scaling } {
  const base = decimal(basePortions);
  const target = decimal(targetPortions);
  const input = decimal(quantity);
  if (base.numerator === 0n) throw new RangeError('Base portions must be positive');
  if (scaling.mode === 'nonlinear') {
    if (!scaling.note.trim()) throw new RangeError('Nonlinear scaling requires a note');
    return { value: format(decimal(scaling.overrideQuantity), options.precision, options.rounding), scaling };
  }
  if (scaling.mode !== 'linear') throw new RangeError('Invalid scaling');
  return { value: format(divide(multiply(input, target), base), options.precision, options.rounding), scaling };
}
