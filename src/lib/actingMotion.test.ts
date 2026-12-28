import test from "node:test";
import assert from "node:assert/strict";
import { getActingMotion, getGaitFrame } from "./actingMotion";
import type { BeatAction } from "../types";

test("gait alternates the front and back feet instead of mirroring them", () => {
  const gait = getGaitFrame(0.12, "walk");
  assert.notEqual(gait.frontFoot.x, gait.backFoot.x);
  assert.ok(Number.isFinite(gait.rootLift));
  assert.ok(Number.isFinite(gait.armSwing));
});

test("swing phase lifts the foot above the ground", () => {
  const lifted = Array.from({ length: 80 }, (_, i) => getGaitFrame(i / 20, "walk"))
    .some((frame) => frame.frontFoot.y < 0 || frame.backFoot.y < 0);
  assert.equal(lifted, true);
});

test("running uses a stronger gait than walking", () => {
  const walk = getGaitFrame(0.17, "walk");
  const run = getGaitFrame(0.17, "run");
  assert.ok(Math.abs(run.frontFoot.x) >= Math.abs(walk.frontFoot.x) * 0.8);
  assert.ok(run.leanDeg > walk.leanDeg);
});

test("beat acting is deterministic for frame-accurate rendering", () => {
  const a = getActingMotion("pick_up", 0.5, 1.25, "focused", false);
  const b = getActingMotion("pick_up", 0.5, 1.25, "focused", false);
  assert.deepEqual(a, b);
});

test("all supported beat actions produce finite motion values", () => {
  const actions: BeatAction[] = [
    "walk", "run", "sit", "stand_up", "turn", "look_at", "pick_up",
    "hold_object", "open_close", "hand_over", "point", "react",
    "think", "surprise", "fear", "sadness", "excitement", "interact",
  ];
  for (const action of actions) {
    const motion = getActingMotion(action, 0.42, 2.1, "happy", true);
    for (const value of Object.values(motion)) assert.ok(Number.isFinite(value), action);
  }
});
