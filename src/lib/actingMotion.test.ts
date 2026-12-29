import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePerformanceBeat } from "./performanceEngine";
import { getActingMotion, getGaitFrame } from "./actingMotion";
import type { BeatAction } from "../types";

test("gait alternates the front and back feet instead of mirroring them", () => {
  const gait = getGaitFrame(0.12, "walk");
  assert.notEqual(gait.frontFoot.x, gait.backFoot.x);
  assert.ok(Number.isFinite(gait.rootLift));
  assert.ok(Number.isFinite(gait.armSwing));
});
test("swing phase lifts the foot above the ground", () => {
  const lifted = Array.from({ length: 80 }, (_, i) => getGaitFrame(i / 20, "walk")).some((f) => f.frontFoot.y < 0 || f.backFoot.y < 0);
  assert.equal(lifted, true);
});
test("running uses a stronger gait than walking", () => {
  const walk = getGaitFrame(0.17, "walk");
  const run = getGaitFrame(0.17, "run");
  assert.ok(run.leanDeg > walk.leanDeg);
});
test("beat acting is deterministic for frame-accurate rendering", () => {
  assert.deepEqual(getActingMotion("pick_up", 0.5, 1.25, "focused", false), getActingMotion("pick_up", 0.5, 1.25, "focused", false));
});
test("all supported beat actions produce finite motion values", () => {
  const actions: BeatAction[] = ["walk","run","sit","stand_up","turn","look_at","pick_up","hold_object","open_close","hand_over","point","react","think","surprise","fear","sadness","excitement","interact"];
  for (const action of actions) for (const value of Object.values(getActingMotion(action, 0.42, 2.1, "happy", true))) assert.ok(Number.isFinite(value), action);
});
test("pickup separates anticipation, contact, and settling phases", () => {
  const early = evaluatePerformanceBeat("pick_up", 0.08);
  const contact = evaluatePerformanceBeat("pick_up", 0.64);
  const settle = evaluatePerformanceBeat("pick_up", 1);
  assert.equal(early.phase, "anticipation");
  assert.equal(contact.phase, "contact");
  assert.equal(settle.phase, "settle");
  assert.ok(contact.contact > early.contact);
  assert.equal(settle.settle, 1);
});
test("reactions use a sharper overshoot than a held-object action", () => {
  assert.ok(evaluatePerformanceBeat("surprise", 0.28).overshoot > evaluatePerformanceBeat("hold_object", 0.28).overshoot);
});


test("pickup, sitting and surprise use visible whole-body mechanics", () => {
  const pickup = getActingMotion("pick_up", 0.58, 1.2, "focused", false);
  const sitting = getActingMotion("sit", 0.65, 1.2, "neutral", false);
  const surprise = getActingMotion("surprise", 0.28, 1.2, "surprised", false);
  assert.ok(pickup.crouch > 0);
  assert.notEqual(pickup.torsoTwistDeg, 0);
  assert.ok(sitting.crouch > 0);
  assert.ok(surprise.shoulderLift > 0);
});
