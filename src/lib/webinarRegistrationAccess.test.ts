import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  createWebinarRegistrationAccessToken,
  hashWebinarRegistrationAccessToken,
} from "./webinarRegistrationAccess";

test("registration recovery tokens are unique 256-bit values", () => {
  const first = createWebinarRegistrationAccessToken();
  const second = createWebinarRegistrationAccessToken();
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(first, second);
});

test("only the token hash is suitable for registration storage", async () => {
  const token = createWebinarRegistrationAccessToken();
  const hash = await hashWebinarRegistrationAccessToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, token);
  assert.equal(hash, await hashWebinarRegistrationAccessToken(token));
});
