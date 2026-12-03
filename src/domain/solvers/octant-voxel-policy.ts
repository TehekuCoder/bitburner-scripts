const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function decodeOctantVoxelData(data: string): number | null {
  const separator = data.indexOf(",");
  if (separator < 0) return null;

  const base = Number(data.slice(0, separator).trim());
  const encoded = data.slice(separator + 1).trim().toUpperCase();
  if (!Number.isFinite(base) || base < 2 || base > 17.6 || !encoded) {
    return null;
  }

  const pointIndex = encoded.indexOf(".");
  if (pointIndex !== encoded.lastIndexOf(".")) return null;
  const integerDigits = pointIndex < 0 ? encoded.length : pointIndex;
  const digits: number[] = [];

  for (const character of encoded) {
    if (character === ".") continue;
    const digit = DIGITS.indexOf(character);
    if (digit < 0 || digit >= base) return null;
    digits.push(digit);
  }

  if (Number.isInteger(base)) {
    const integerPart = pointIndex < 0 ? encoded : encoded.slice(0, pointIndex);
    const fractionalPart = pointIndex < 0 ? "" : encoded.slice(pointIndex + 1);
    const integerValue = Number.parseInt(integerPart || "0", base);
    if (!Number.isFinite(integerValue)) return null;

    let fractionalValue = 0;
    for (let index = 0; index < fractionalPart.length; index++) {
      const digit = DIGITS.indexOf(fractionalPart[index]);
      fractionalValue += digit / base ** (index + 1);
    }

    const value = integerValue + fractionalValue;
    if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) {
      return null;
    }
    return Math.round(value);
  }

  let value = 0;
  let digitIndex = 0;

  for (let index = 0; index < encoded.length; index++) {
    const character = encoded[index];
    if (character === ".") continue;

    const digit = digits[digitIndex++];

    const exponent =
      pointIndex < 0 ? integerDigits - index - 1 : pointIndex - index - (index > pointIndex ? 0 : 1);
    value += digit * base ** exponent;
  }

  if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) {
    return null;
  }
  return Math.round(value);
}
