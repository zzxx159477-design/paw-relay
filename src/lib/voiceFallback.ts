import type { Clinic } from "./cloud/types.ts";
import type { ClinicRoutingOption } from "../types/pet.ts";

export const VOICE_MAP_SEARCH_URL = "https://www.google.com/maps/search/24小時+動物醫院+急診/";
export const MANUAL_SELECTION_REQUIRED = "請至少勾選一項症狀或生命徵象，再產出分級。";

export interface VoiceClinic {
  id: string;
  name: string;
  phone: string;
  tel: string | null;
  district: string;
  is24h: boolean;
  demo: boolean;
  status?: string;
}

const SEEDED_DEMO_CLINICS = new Set([
  "clinic-ty-24h",
  "clinic-zl-care",
  "clinic-art-warm",
  "clinic-nk-night",
]);

export function clinicTel(phone: string | undefined | null): string | null {
  const raw = (phone || "").trim();
  if (!raw || !/^[+\d\s().-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  return "tel:" + (raw.startsWith("+") ? "+" : "") + digits;
}

function sortClinics(list: VoiceClinic[]): VoiceClinic[] {
  return list
    .map((clinic, index) => ({ clinic, index }))
    .sort((a, b) => Number(b.clinic.is24h) - Number(a.clinic.is24h) || a.index - b.index)
    .map((x) => x.clinic);
}

export function voiceClinicsFromCloud(
  clinics: readonly Clinic[]
): VoiceClinic[] {
  return sortClinics(
    clinics.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone || "",
      tel: clinicTel(c.phone),
      district: c.district || "",
      is24h: /24\s*(h|hr|hrs|hours?|小時|小时)/i.test(c.name),
      demo:
        SEEDED_DEMO_CLINICS.has(c.id) ||
        /示範/.test(c.name),
      status: c.erStatus,
    }))
  );
}

export function voiceClinicsFromDemo(clinics: readonly ClinicRoutingOption[]): VoiceClinic[] {
  return sortClinics(
    clinics.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      tel: clinicTel(c.phone),
      district: c.district,
      is24h: c.is24h,
      demo: true,
    }))
  );
}

export function hasManualTriageSelection(input: {
  answers: Record<string, string | string[]>;
  visibleQuestionIds: readonly string[];
  vitals: Record<string, string[]>;
  fallbackAnswers?: Record<string, string | undefined>;
}): boolean {
  const filled = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v.some((x) => Boolean(x && x.trim())) : Boolean(v && v.trim());
  if (input.visibleQuestionIds.some((id) => filled(input.answers[id]))) return true;
  if (Object.values(input.vitals).some((v) => filled(v))) return true;
  return Object.values(input.fallbackAnswers || {}).some((v) => Boolean(v));
}

export function shouldBlockManualTriage(
  input: Parameters<typeof hasManualTriageSelection>[0],
  level: "red" | "amber" | "green"
): boolean {
  return level === "green" && !hasManualTriageSelection(input);
}

export function manualSubmissionText(symptomText: string, otherComplaintNote: string): string {
  return symptomText.trim() || otherComplaintNote.trim() || "";
}
