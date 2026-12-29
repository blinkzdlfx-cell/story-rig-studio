import test from "node:test";
import assert from "node:assert/strict";
import { getHandoverPoint, inferSceneChoreography } from "./choreography";
const scene = {
  id: "scene_1", durationSec: 8, narrationText: "Maya picked up the wallet. She handed it to Leo. Leo smiled.",
  speakerCharacterId: "maya",
  activeCharacters: [
    { characterId: "maya", slot: "left" as const, facing: "right" as const, pose: "idle" as const, emotion: "focused" as const },
    { characterId: "leo", slot: "right" as const, facing: "left" as const, pose: "idle" as const, emotion: "neutral" as const },
  ],
  background: { preset: "cozy_room" as const, timeOfDay: "day" as const, skyColor: "#000000", groundColor: "#000000", props: ["wallet"] },
  customProps: [],
};
test("fallback choreography detects pickup and coordinated handover", () => {
  const beats = inferSceneChoreography(scene);
  assert.equal(beats[0].action, "pick_up"); assert.equal(beats[0].targetPropId, "wallet");
  assert.equal(beats[1].action, "hand_over"); assert.equal(beats[1].targetCharacterId, "leo");
  assert.equal(beats[1].targetPropId, "wallet");
});
test("handover uses one deterministic, continuous arc shared by both hands", () => {
  const from = { x: 100, scale: 1, facing: "right" as const }, to = { x: 300, scale: 1, facing: "left" as const };
  const start = getHandoverPoint(from, to, 400, 0.18), middle = getHandoverPoint(from, to, 400, 0.51), end = getHandoverPoint(from, to, 400, 0.84);
  assert.ok(start.x < middle.x && middle.x < end.x); assert.ok(middle.y < start.y && middle.y < end.y);
  assert.deepEqual(middle, getHandoverPoint(from, to, 400, 0.51));
});
test("fallback choreography clamps scene timing and never invents a partner", () => {
  const solo = { ...scene, activeCharacters: [scene.activeCharacters[0]] }, beats = inferSceneChoreography(solo);
  assert.equal(beats[1].action, "hold_object"); assert.equal(beats[1].targetCharacterId, undefined);
  assert.equal(beats[1].targetPropId, "wallet"); assert.ok(beats.every((beat) => beat.startSec >= 0 && beat.endSec <= solo.durationSec));
});
