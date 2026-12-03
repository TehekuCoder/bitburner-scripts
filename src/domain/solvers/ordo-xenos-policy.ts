export function getOrdoXenosPasswordCandidate(
  data: string,
  passwordLength: number,
  passwordFormat: string,
): string | null {
  if (
    passwordFormat !== "alphabetic" ||
    !Number.isSafeInteger(passwordLength) ||
    passwordLength < 1
  ) return null;

  const separator = data.indexOf(";");
  if (separator < 0 || separator !== data.lastIndexOf(";")) return null;

  const encrypted = data.slice(0, separator).trim();
  const maskTokens = data.slice(separator + 1).trim().split(/\s+/);
  if (
    encrypted.length !== passwordLength ||
    maskTokens.length !== passwordLength ||
    !/^[\x20-\x7e]+$/.test(encrypted)
  ) return null;

  const decoded = [...encrypted]
    .map((character, index) => {
      const mask = maskTokens[index];
      if (!/^[01]{8}$/.test(mask)) return null;
      const code = character.charCodeAt(0) ^ Number.parseInt(mask, 2);
      return String.fromCharCode(code);
    });

  if (decoded.some((character) => character === null)) return null;
  const password = decoded.join("");
  return /^[a-z]+$/i.test(password) ? password : null;
}
