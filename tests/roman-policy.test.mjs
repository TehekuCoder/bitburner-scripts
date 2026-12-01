import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeRomanNumeral,
  parseRomanFeedback,
  parseRomanPasswordRange,
} from "../src/domain/solvers/roman-policy.ts";

test("BellaCuore decodes standard Roman numerals and nulla", () => {
  assert.equal(decodeRomanNumeral("MCMXCIV"), 1994);
  assert.equal(decodeRomanNumeral("nulla"), 0);
  assert.equal(decodeRomanNumeral("The password is CIV"), null);
});

test("BellaCuore parses an inclusive Roman numeral range", () => {
  assert.deepEqual(parseRomanPasswordRange("XLII,CXX"), {
    minimum: 42,
    maximum: 120,
  });
  assert.equal(parseRomanPasswordRange("C,XL"), null);
});

test("BellaCuore feedback is matched to the attempted password", () => {
  const logs = [
    JSON.stringify({
      message: "ALTUS NIMIS",
      passwordAttempted: "90",
      code: 401,
    }),
    JSON.stringify({
      message: "PARUM BREVIS",
      passwordAttempted: "50",
      code: 401,
    }),
  ];

  assert.equal(parseRomanFeedback(logs, "50"), "too-low");
  assert.equal(parseRomanFeedback(logs, "75"), null);
  assert.equal(
    parseRomanFeedback(
      ["message: ALTUS NIMISdata: ALTUS NIMISpasswordAttempted: 90code: 401"],
      "90",
    ),
    "too-high",
  );
});
