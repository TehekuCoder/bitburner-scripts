import assert from "node:assert/strict";
import test from "node:test";
import {
  getRateMyPixAlphabet,
  isValidRateMyPixCandidate,
  parseRateMyPixScore,
  recoverPasswordByPositionScore,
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

test("RateMyPix selects the newest matching feedback among captured log chatter", () => {
  const logs = [
    "message: Not spicy enoughdata: 0/5passwordAttempted: 40000code: 401",
    "message: heartbeat check (alive)",
    "message: Not spicy enoughdata: 🌶️/5passwordAttempted: 40000code: 401",
  ];

  assert.equal(parseRateMyPixScore(logs, "40000", 5), 1);
});

test("RateMyPix parses four-character password feedback", () => {
  assert.equal(
    parseRateMyPixScore(
      [{
        data: "🌶️🌶️🌶️/4",
        passwordAttempted: "0123",
      }],
      "0123",
      4,
    ),
    3,
  );
});

test("RateMyPix accepts feedback without an attempt marker only for a fresh probe", () => {
  assert.equal(
    parseRateMyPixScore(
      ["message: Not spicy enoughdata: 🌶️🌶️/5passwordAttempted:"],
      "01000",
      5,
    ),
    2,
  );
  assert.equal(
    parseRateMyPixScore(
      [{
        data: "🌶️/5",
        passwordAttempted: "558",
      }],
      "01000",
      5,
    ),
    null,
  );
});

test("RateMyPix recovers each character while comparing against the updated score", async () => {
  const password = "55812";
  const guessScores = [];
  const recovered = await recoverPasswordByPositionScore(
    "0123456789",
    password.length,
    async (guess) => {
      const score = [...guess].reduce(
        (total, character, index) =>
          total + Number(character === password[index]),
        0,
      );
      guessScores.push(score);
      return score;
    },
  );

  assert.equal(recovered, password);
  assert.ok(guessScores.includes(password.length));
});

test("RateMyPix rejects cached passwords with the wrong length or alphabet", () => {
  assert.equal(isValidRateMyPixCandidate("558", "numeric", 5), false);
  assert.equal(isValidRateMyPixCandidate("55a12", "numeric", 5), false);
  assert.equal(isValidRateMyPixCandidate("55812", "numeric", 5), true);
});
