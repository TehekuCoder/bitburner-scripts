export function evaluateMathExpression(expression: string): number | null {
  const compact = expression
    .replace(/[×·ҳ]/g, "*")
    .replace(/[÷]/g, "/")
    .replace(/[➖−–]/g, "-")
    .replace(/[➕]/g, "+")
    .replace(/\s+/g, "");
  if (!compact || compact.length > 512) return null;

  const tokens =
    compact.match(/(?:\d+(?:\.\d*)?|\.\d+|\*\*|[()+\-*/%^])/g) ?? [];
  if (tokens.length === 0 || tokens.length > 128 || tokens.join("") !== compact) {
    return null;
  }

  let index = 0;

  function parsePrimary(): number | null {
    const token = tokens[index];
    if (token === undefined) return null;

    if (token === "(") {
      index++;
      const value = parseAdditive();
      if (value === null || tokens[index] !== ")") return null;
      index++;
      return value;
    }

    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) return null;
    index++;
    const value = Number(token);
    return Number.isFinite(value) ? value : null;
  }

  function parsePower(): number | null {
    const base = parsePrimary();
    if (base === null) return null;

    const operator = tokens[index];
    if (operator !== "^" && operator !== "**") return base;
    index++;

    const exponent = parseUnary();
    if (exponent === null) return null;
    const value = base ** exponent;
    return Number.isFinite(value) ? value : null;
  }

  function parseUnary(): number | null {
    const operator = tokens[index];
    if (operator === "+" || operator === "-") {
      index++;
      const value = parseUnary();
      if (value === null) return null;
      return operator === "-" ? -value : value;
    }
    return parsePower();
  }

  function parseMultiplicative(): number | null {
    let value = parseUnary();
    if (value === null) return null;

    while (["*", "/", "%"].includes(tokens[index] ?? "")) {
      const operator = tokens[index++];
      const right = parseUnary();
      if (right === null) return null;

      if (operator === "*") value *= right;
      else if (operator === "/") value /= right;
      else value %= right;
      if (!Number.isFinite(value)) return null;
    }
    return value;
  }

  function parseAdditive(): number | null {
    let value = parseMultiplicative();
    if (value === null) return null;

    while (tokens[index] === "+" || tokens[index] === "-") {
      const operator = tokens[index++];
      const right = parseMultiplicative();
      if (right === null) return null;

      value = operator === "+" ? value + right : value - right;
      if (!Number.isFinite(value)) return null;
    }
    return value;
  }

  const result = parseAdditive();
  return result !== null && index === tokens.length ? result : null;
}

export function getMathMLPasswordCandidate(
  expression: string,
  passwordLength: number,
  passwordFormat: string = "ASCII",
): string | null {
  if (!Number.isSafeInteger(passwordLength) || passwordLength < 1) return null;
  if (passwordFormat !== "ASCII" && passwordFormat !== "numeric") return null;

  const value = evaluateMathExpression(expression);
  if (value === null) return null;
  if (
    passwordFormat === "numeric" &&
    (!Number.isSafeInteger(value) || value < 0)
  ) return null;

  const password = String(value);
  if (
    password.length !== passwordLength ||
    (passwordFormat === "numeric"
      ? !/^\d+$/.test(password)
      : !/^[\x20-\x7e]+$/.test(password))
  ) {
    return null;
  }
  return password;
}
