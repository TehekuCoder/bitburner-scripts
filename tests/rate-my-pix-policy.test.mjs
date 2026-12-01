import assert from "node:assert/strict";
import test from "node:test";
import {
  getRateMyPixAlphabet,
  parseRateMyPixScore,
} from "../src/domain/solvers/rate-my-pix-policy.ts";

test("RateMyPix maps supported formats to the generated character sets", () => {
  assert.equal(getRateMyPixAlphabet("numeric"), "0123456789");
  assert.equal(
    getRateMyPixAlphabet("alphanumeric"),
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
  );
  assert.equal(getRateMyPixAlphabet("unicode"), null);
});

test("RateMyPix parses zero and pepper feedback only for the matching attempt", () => {
  const logs = [
    JSON.stringify({
      message: "Not spicy enough",
      data: "0/5",
      passwordAttempted: "00000",
      code: 401,
    }),
    JSON.stringify({
      message: "Not spicy enough",
      data: "🌶️🌶️/5",
      passwordAttempted: "01000",
      code: 401,
    }),
  ];

  assert.equal(parseRateMyPixScore(logs, "00000", 5), 0);
  assert.equal(parseRateMyPixScore(logs, "01000", 5), 2);
  assert.equal(parseRateMyPixScore(logs, "01000", 4), null);
  assert.equal(parseRateMyPixScore(logs, "99999", 5), null);
});

test("RateMyPix parses the plain heartbleed log representation", () => {
  assert.equal(
    parseRateMyPixScore(
      ["message: Not spicy enoughdata: 🌶️/5passwordAttempted: 01234code: 401"],
      "01234",
      5,
    ),
    1,
  );
});
