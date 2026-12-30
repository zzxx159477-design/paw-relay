import { extractRuleCriticalPrechecks } from "./triageTextRules.ts";
import { buildLocalFallbackHandoverSummary } from "./ai/triageAssist.ts";
import { decodeShare, encodeShare } from "./share.ts";
import { presentShare } from "./sharePresent.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { INITIAL_PETS, TAOYUAN_DEMO_CLINICS } from "../data/demoData.ts";
import { seedSnapshot } from "./cloud/seed.ts";
import {
  clinicTel,
  hasManualTriageSelection,
  shouldBlockManualTriage,
  manualSubmissionText,
  voiceClinicsFromCloud,
  voiceClinicsFromDemo,
} from "./voiceFallback.ts";
import {
  detectFallbackFollowUpNeed,
  EMPTY_VITALS,
  evaluateTriageRuleEngine,
  getFallbackQuestionsForSelection,
} from "./triageEngine.ts";

test("voice fallback clinics put 24h emergency first and label demo data", () => {
  const cloud = voiceClinicsFromCloud([...seedSnapshot(Date.now()).clinics].reverse());
  assert.equal(cloud[0].id, "clinic-ty-24h");
  assert.equal(cloud[0].is24h, true);
  assert.ok(cloud.every((c) => c.demo));
  assert.equal(cloud[0].tel, "tel:030000124");

  const demo = voiceClinicsFromDemo([...TAOYUAN_DEMO_CLINICS].reverse());
  assert.deepEqual(demo.map((c) => c.is24h), [true, true, false]);
  assert.ok(demo.every((c) => c.demo));
  assert.equal(clinicTel(""), null);
  assert.equal(clinicTel("javascript:alert(1)"), null);
  assert.equal(clinicTel("+886 2-0000-0000"), "tel:+886200000000");
});

test("manual triage requires a visible checked item", () => {
  const base = {
    answers: {} as Record<string, string[]>,
    visibleQuestionIds: ["respEffort"],
    vitals: { ...EMPTY_VITALS },
  };
  assert.equal(hasManualTriageSelection(base), false);
  assert.equal(hasManualTriageSelection({ ...base, answers: { otherQ: ["x"] } }), false);
  assert.equal(hasManualTriageSelection({ ...base, answers: { respEffort: ["嚴重呼吸窘迫姿勢"] } }), true);
  assert.equal(
    hasManualTriageSelection({ ...base, vitals: { ...EMPTY_VITALS, mentation: ["昏迷／意識喪失"] } }),
    true
  );
});

test("manual triage scores checked symptoms and keeps existing text rules", () => {
  const pet = INITIAL_PETS[0];
  const base = {
    pet,
    activeMeds: [],
    symptomText: manualSubmissionText("", ""),
    category: "respiratory" as const,
    manualCategories: ["respiratory" as const],
    answers: { respEffort: ["嚴重呼吸窘迫姿勢"] },
    vitals: EMPTY_VITALS,
    hasMedia: false,
  };
  const red = evaluateTriageRuleEngine(base);
  assert.equal(red.level, "red");

  const normal = { ...base, answers: { respEffort: ["休息時起伏平順"] } };
  assert.equal(detectFallbackFollowUpNeed(normal).triggered, false);
  const normalResult = evaluateTriageRuleEngine(normal);
  assert.equal(normalResult.level, "green");
  assert.ok(!normalResult.keyObservations.join(" ").includes("這是在描述毛孩的狀況嗎"));

  const vague = { ...normal, symptomText: manualSubmissionText("今天狀態怪怪的", "") };
  const fb = detectFallbackFollowUpNeed(vague);
  assert.equal(fb.triggered, true);
  assert.equal(fb.layer, "categorized");
  const ids = getFallbackQuestionsForSelection(fb.detectedDomains, fb.extraQuestionIds).map((q) => q.id);
  assert.ok(ids.includes("q_breath_distress"));
  assert.equal(evaluateTriageRuleEngine(vague).level, "amber");
  assert.equal(
    evaluateTriageRuleEngine({ ...vague, fallbackAnswers: { q_breath_distress: "yes" } }).level,
    "red"
  );
});

test("unchecked manual triage is blocked only when the rules give green", () => {
  const pet = INITIAL_PETS[0];
  const base: Parameters<typeof evaluateTriageRuleEngine>[0] = {
    pet,
    activeMeds: [],
    symptomText: "",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    hasMedia: false,
  };
  const none = {
    answers: {} as Record<string, string[]>,
    visibleQuestionIds: ["respEffort"],
    vitals: { ...EMPTY_VITALS },
  };
  const blocked = (extra: Partial<typeof base>) => {
    const result = evaluateTriageRuleEngine({ ...base, ...extra });
    return { level: result.level, blocked: shouldBlockManualTriage(none, result.level) };
  };

  assert.deepEqual(blocked({}), { level: "green", blocked: true });
  assert.deepEqual(blocked({ symptomText: "   " }), { level: "green", blocked: true });
  assert.deepEqual(blocked({ temperatureC: 38.6, restingRR: 25 }), { level: "green", blocked: true });
  assert.deepEqual(blocked({ symptomText: "沒有呼吸" }), { level: "red", blocked: false });
  assert.deepEqual(blocked({ temperatureC: 40.5 }), { level: "red", blocked: false });
  assert.deepEqual(blocked({ temperatureC: 39.6 }), { level: "amber", blocked: false });
  assert.deepEqual(blocked({ restingRR: 50 }), { level: "red", blocked: false });
  assert.deepEqual(blocked({ restingRR: 35 }), { level: "amber", blocked: false });
  assert.deepEqual(blocked({ otherSectionNotes: { vitals_other: "沒有呼吸" } }), { level: "red", blocked: false });

  const pre = extractRuleCriticalPrechecks(pet, "沒有呼吸");
  assert.deepEqual(pre.categories, ["respiratory"]);
  assert.deepEqual(pre.precheckedAnswers.respEffort, ["嚴重呼吸窘迫姿勢"]);
  assert.deepEqual(pre.precheckedVitals.breathing, ["明顯呼吸費力／伸頸喘氣"]);
  assert.equal(
    shouldBlockManualTriage({ ...none, answers: { respEffort: ["休息時起伏平順"] } }, "green"),
    false
  );
});

test("blank manual complaint keeps a nonblank description through handover storage and sharing", () => {
  const fallback = "未填寫文字描述（依勾選項目檢核）";
  for (const pet of INITIAL_PETS) {
    for (const text of ["", "   "]) {
      const handover = evaluateTriageRuleEngine({
        pet,
        activeMeds: [],
        symptomText: manualSubmissionText(text, ""),
        category: "general",
        answers: {},
        vitals: EMPTY_VITALS,
        temperatureC: 40.5,
        hasMedia: false,
      });
      assert.equal(handover.chiefComplaintTimeline, fallback);
      assert.ok(handover.actionTitle.trim());

      const local = buildLocalFallbackHandoverSummary({ pet, handover, followUpAnswers: [] });
      assert.ok(local.summary.includes(fallback));

      const saved = JSON.parse(JSON.stringify(handover)) as typeof handover;
      assert.equal(saved.chiefComplaintTimeline, fallback);

      const code = encodeShare({
        v: 1,
        kind: "previsit",
        at: handover.createdAt,
        level: "red",
        complaint: handover.chiefComplaintTimeline,
        summary: local.summary,
        from: "owner",
      });
      const decoded = decodeShare(code);
      assert.ok(decoded);
      assert.equal(presentShare(decoded).complaint, fallback);
    }
  }
});
