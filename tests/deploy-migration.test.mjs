import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const deploy = readFileSync(new URL("../scripts/deploy/vps-receive-images.sh", import.meta.url), "utf8");

test("deploy de rotina não substitui o Supabase pelo snapshot antigo do Firestore", () => {
  assert.match(deploy, /\.firestore-migration-complete/);
  assert.match(deploy, /--apply-if-empty/);
  assert.doesNotMatch(deploy, /--refresh/);
});
