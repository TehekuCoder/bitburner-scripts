import assert from "node:assert/strict";
import test from "node:test";
import {
  getAccountsManagerRange,
  parseAccountsManagerFeedback,
} from "../src/domain/solvers/accounts-manager-policy.ts";

test("AccountsManager intersects the advertised interval with password length", () => {
  assert.deepEqual(
    getAccountsManagerRange(
      "The password is a number between 0 and 100",
      "",
      2,
    ),
    { minimum: 10, maximum: 99 },
  );
  assert.deepEqual(
    getAccountsManagerRange(
      "The password is a number between 0 and 100",
      "",
      3,
    ),
    { minimum: 100, maximum: 100 },
  );
});

test("AccountsManager decodes Roman numeral ranges", () => {
  assert.deepEqual(
    getAccountsManagerRange(
      "The password is a number between C and MMM",
      "",
      4,
    ),
    { minimum: 1000, maximum: 3000 },
  );
});

test("AccountsManager reads direct Higher/Lower response data", () => {
  assert.equal(parseAccountsManagerFeedback("", "Higher", [], "50"), "higher");
  assert.equal(parseAccountsManagerFeedback("", "Lower", [], "50"), "lower");
  assert.equal(
    parseAccountsManagerFeedback("", "PARUM BREVIS", [], "50"),
    "higher",
  );
  assert.equal(
    parseAccountsManagerFeedback("", "ALTUS NIMIS", [], "50"),
    "lower",
  );
});

test("AccountsManager only accepts matching Heartbleed attempt feedback", () => {
  const logs = [
    JSON.stringify({
      message: "The password is a number between 0 and 100",
      data: "Lower",
      passwordAttempted: "25",
    }),
    JSON.stringify({
      message: "The password is a number between 0 and 100",
      data: "Higher",
      passwordAttempted: "50",
    }),
  ];
  assert.equal(
    parseAccountsManagerFeedback("", "", logs, "50"),
    "higher",
  );
  assert.equal(
    parseAccountsManagerFeedback("", "", logs, "75"),
    null,
  );
});

test("AccountsManager accepts unlabelled feedback only alongside its exact prompt", () => {
  assert.equal(
    parseAccountsManagerFeedback(
      "",
      "",
      ["message: The password is a number between 0 and 100data: HigherpasswordAttempted:"],
      "50",
    ),
    "higher",
  );
  assert.equal(
    parseAccountsManagerFeedback("", "", ["data: Higher"], "50"),
    null,
  );
});
