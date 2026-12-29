import type { Scene, SceneBeat } from "../types";
export interface HandoverActor { x: number; scale: number; facing: "left" | "right"; }
export function getHandoverPoint(from: HandoverActor, to: HandoverActor, groundY: number, progress: number): { x: number; y: number } {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const t = Math.max(0, Math.min(1, (p - 0.18) / 0.66));
  const eased = t * t * (3 - 2 * t);
  const scale = (from.scale + to.scale) / 2;
  const fromHandX = from.x + (from.facing === "right" ? 23 : -23) * from.scale;
  const toHandX = to.x + (to.facing === "left" ? -23 : 23) * to.scale;
  return { x: fromHandX + (toHandX - fromHandX) * eased, y: groundY - 86 * scale - Math.sin(Math.PI * eased) * 32 * scale };
}
function actionForSentence(sentence: string): SceneBeat["action"] {
  const s = sentence.toLowerCase();
  if (/\b(handed|hand over|gave|give|passed|pass|offered|received|took from)\b/.test(s)) return "hand_over";
  if (/\b(picked up|pick up|grabbed|grab|collected|lifted|lift|reached for)\b/.test(s)) return "pick_up";
  if (/\b(opened|open|closed|close|unlocked|shut)\b/.test(s)) return "open_close";
  if (/\b(ran|run|rushed|sprinted|chased)\b/.test(s)) return "run";
  if (/\b(walked|walk|entered|approached|left|arrived)\b/.test(s)) return "walk";
  if (/\b(sat down|sat|sits)\b/.test(s)) return "sit";
  if (/\b(stood up|stood|rose|got up)\b/.test(s)) return "stand_up";
  if (/\b(pointed|points|pointing)\b/.test(s)) return "point";
  if (/\b(thought|wondered|considered|remembered)\b/.test(s)) return "think";
  if (/\b(startled|surprised|shocked|suddenly)\b/.test(s)) return "surprise";
  if (/\b(frightened|afraid|scared|feared)\b/.test(s)) return "fear";
  if (/\b(celebrated|cheered|excited|rejoiced)\b/.test(s)) return "excitement";
  if (/\b(sad|cried|wept|disappointed)\b/.test(s)) return "sadness";
  if (/\b(looked at|noticed|watched|stared)\b/.test(s)) return "look_at";
  return "react";
}
export function inferSceneChoreography(scene: Pick<Scene, "id" | "durationSec" | "narrationText" | "speakerCharacterId" | "activeCharacters" | "background" | "customProps">): SceneBeat[] {
  const narration = String(scene.narrationText || "").trim();
  if (!narration) return [];
  const sentences = (narration.match(/[^.!?]+[.!?]?/g) || [narration]).map((s) => s.trim()).filter(Boolean).slice(0, 4);
  const actorId = scene.activeCharacters.some((c) => c.characterId === scene.speakerCharacterId) ? scene.speakerCharacterId : scene.activeCharacters[0]?.characterId;
  if (!actorId) return [];
  const partner = scene.activeCharacters.find((c) => c.characterId !== actorId);
  const propCandidates = [...(scene.customProps || []).map((p) => ({ id: p.id, label: p.label })), ...(scene.background?.props || []).map((p) => ({ id: p, label: p }))];
  const duration = Math.max(1, Number.isFinite(scene.durationSec) ? scene.durationSec : 4);
  const count = sentences.length;
  let carriedPropId: string | undefined;
  return sentences.map((sentence, index) => {
    const suggestedAction = actionForSentence(sentence);
    const action = suggestedAction === "hand_over" && !partner ? "hold_object" : suggestedAction;
    const normalized = sentence.toLowerCase();
    const matchedProp = propCandidates.find((p) => [p.id, p.label].some((candidate) => {
      const words = candidate.toLowerCase().replace(/[_-]+/g, " ").split(/\s+/).filter((w) => w.length > 2);
      return words.length > 0 && words.some((word) => normalized.includes(word));
    }));
    const actionPropId = matchedProp?.id || (action === "hand_over" || action === "hold_object" ? carriedPropId : undefined);
    if ((action === "pick_up" || action === "hold_object") && actionPropId) carriedPropId = actionPropId;
    const startSec = (duration * index) / count;
    const endSec = Math.min(duration, Math.max(startSec + 0.45, (duration * (index + 1)) / count));
    const cuePhrase = sentence.split(/\s+/).slice(0, 6).join(" ").replace(/[.!?]+$/, "");
    return {
      id: `inferred_${scene.id}_${index + 1}`, startSec, endSec, cuePhrase: cuePhrase || undefined,
      actionDescription: sentence.slice(0, 120), actorId, action,
      emotion: action === "surprise" ? "surprised" : action === "fear" ? "sad" : action === "think" ? "focused" : "happy",
      targetCharacterId: action === "hand_over" ? partner?.characterId : undefined,
      targetPropId: action === "pick_up" || action === "open_close" || action === "hand_over" || action === "hold_object" ? actionPropId : undefined,
      heldProp: action === "hand_over" || action === "hold_object" ? actionPropId : undefined,
    };
  });
}
