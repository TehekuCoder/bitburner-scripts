export function getPr0verFl0Payload(bufferLength: number): string | null {
  if (!Number.isSafeInteger(bufferLength) || bufferLength < 1) return null;
  return "A".repeat(bufferLength * 2);
}

export function isValidPr0verFl0Payload(
  password: string,
  bufferLength: number,
): boolean {
  return password === getPr0verFl0Payload(bufferLength);
}
