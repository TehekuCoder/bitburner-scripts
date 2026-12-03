export function getBinaryPasswordCandidate(
  data: string,
  passwordLength: number,
  passwordFormat: string,
): string | null {
  if (
    passwordFormat !== "alphabetic" ||
    !Number.isSafeInteger(passwordLength) ||
    passwordLength < 1
  ) return null;

  const bytes = data.trim().split(/\s+/);
  if (
    bytes.length !== passwordLength ||
    bytes.some((byte) => !/^[01]{8}$/.test(byte))
  ) return null;

  const password = bytes
    .map((byte) => String.fromCharCode(Number.parseInt(byte, 2)))
    .join("");

  return /^[a-z]+$/i.test(password) ? password : null;
}
