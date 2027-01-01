# StoryRig Studio — Character Performance Architecture

## Runtime model
The renderer remains deterministic and frame-based: the same project and frame must always produce the same SVG scene. Remotion's frame timeline drives the performance evaluator; browser preview, local render and export continue to share StoryStageSvg.

## Performance layers
1. Beat timing: narration cue phrases align to scene word timestamps in timeline.ts.
2. Performance phases: performanceEngine.ts divides each action into anticipation, action, contact, recovery and settle.
3. Body mechanics: actingMotion.ts supplies lean, crouch, shoulder lift, torso follow-through, head tilt and recoil. ikKinematics.ts converts world-space hand targets into articulated two-bone arm poses.
4. Interaction blocking: choreography.ts provides shared world-space transfer paths. Giver and receiver use the same point while their arm IK follows it; object ownership changes at handoff.
5. Fallback direction: inferSceneChoreography() derives conservative narration-aligned beats for older projects or AI scenes that omit beats. It does not overwrite saved project data.

## AI shot direction
The scene generator is instructed to provide word-locked beats, explicit stage start/end positions and facing, active partner IDs, object identity and visible listener reactions. Server sanitization rejects partner IDs that are not present in the scene.

## Scope
This upgrade improves 2D cutout acting, coordinated character interaction, prop contact and staging. It does not add a 3D renderer, a new voice model, or lip sync. Existing voice and export behaviour is preserved.

## Validation
Run bun run lint, bun run test:acting, and bun run build. Regression tests cover deterministic phase timing, gait, fallback action detection, and the shared object handoff trajectory.