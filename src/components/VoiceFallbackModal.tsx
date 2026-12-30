"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight, ListChecks, MapPin, Mic, Phone } from "lucide-react";
import { Modal } from "@/components/Modal";
import { fetchClinics } from "@/lib/cloud/client";
import { ER_DISCLAIMER } from "@/lib/cloud/logic";
import { TAOYUAN_DEMO_CLINICS } from "@/data/demoData";
import {
  VOICE_MAP_SEARCH_URL,
  voiceClinicsFromCloud,
  voiceClinicsFromDemo,
  type VoiceClinic,
} from "@/lib/voiceFallback";

function HospitalList({ isDemoActive }: { isDemoActive: boolean }) {
  const [clinics, setClinics] = useState<VoiceClinic[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fallback = () => {
      setClinics(isDemoActive ? voiceClinicsFromDemo(TAOYUAN_DEMO_CLINICS) : []);
    };
    setLoading(true);
    const timer = setTimeout(() => {
      if (cancelled) return;
      cancelled = true;
      fallback();
      setLoading(false);
    }, 5000);
    fetchClinics()
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.clinics) ? voiceClinicsFromCloud(data.clinics) : [];
        if (list.length > 0) setClinics(list);
        else fallback();
      })
      .catch(() => {
        if (!cancelled) fallback();
      })
      .finally(() => {
        clearTimeout(timer);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isDemoActive]);

  const hasDemo = clinics.some((c) => c.demo);

  return (
    <div className="space-y-3" data-testid="voice-hospital-list">
      <p className="text-xs text-slate-600">{ER_DISCLAIMER}</p>
      {loading ? (
        <p className="py-4 text-center text-xs text-slate-500" role="status">正在讀取院所資料…</p>
      ) : clinics.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700" data-testid="voice-hospital-empty">
          目前沒有可顯示的院所資料，請用地圖搜尋附近的動物醫院。
        </p>
      ) : (
        <>
          {hasDemo && (
            <p className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700" data-testid="voice-hospital-demo">
              標示「示範」的院所與電話為示範資料，並非真實聯絡資訊，請勿撥打。
            </p>
          )}
          <ul className="space-y-2">
            {clinics.map((c) => (
              <li key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-950 break-words">{c.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      {c.district && <span>{c.district}</span>}
                      {c.is24h && (
                        <span className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-semibold text-slate-800">24 小時急診</span>
                      )}
                      {c.demo && (
                        <span className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-semibold text-slate-700">示範</span>
                      )}
                      {c.status === "closed" && <span>目前未收急診</span>}
                    </div>
                  </div>
                </div>
                {c.tel ? (
                  <a
                    href={c.tel}
                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    撥打 {c.phone}
                    {c.demo ? "（示範）" : ""}
                  </a>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">未提供電話</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <a
        href={VOICE_MAP_SEARCH_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 underline underline-offset-2"
      >
        <MapPin className="h-3.5 w-3.5" />
        開啟 Google 地圖搜尋 24 小時動物急診
      </a>
    </div>
  );
}

export function VoiceFallbackModal({
  open,
  message,
  isDemoActive,
  manualDisabled,
  onClose,
  onManual,
  onRetry,
}: {
  open: boolean;
  message: string;
  isDemoActive: boolean;
  manualDisabled?: boolean;
  onClose: () => void;
  onManual: () => void;
  onRetry: () => void;
}) {
  const [view, setView] = useState<"choices" | "hospitals">("choices");
  useEffect(() => {
    if (open) setView("choices");
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={view === "hospitals" ? "打電話給醫院" : "語音輸入無法辨識"}
      resetScrollKey={view}
    >
      {view === "hospitals" ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setView("choices")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回其他選項
          </button>
          <HospitalList isDemoActive={isDemoActive} />
        </div>
      ) : (
        <div className="space-y-3" data-testid="voice-fallback-choices">
          <p className="text-xs leading-relaxed text-slate-600">
            {message}
          </p>
          <p className="text-sm font-medium text-slate-900">請選擇接下來的處理方式</p>
          <button
            type="button"
            data-testid="voice-fallback-call"
            onClick={() => setView("hospitals")}
            className="flex w-full items-center gap-3 rounded-xl border border-slate-300 bg-slate-900 px-4 py-3.5 text-left text-white hover:bg-slate-800"
          >
            <Phone className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">打電話給醫院</span>
              <span className="mt-0.5 block text-xs opacity-80">查看院所並選擇要撥打的電話</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0" />
          </button>
          <button
            type="button"
            data-testid="voice-fallback-manual"
            disabled={manualDisabled}
            onClick={onManual}
            className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left text-slate-900 hover:bg-slate-50 disabled:opacity-50"
          >
            <ListChecks className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">純手動紀錄</span>
              <span className="mt-0.5 block text-xs text-slate-500">自己勾選症狀，由系統計算分級燈號</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          </button>
          <button
            type="button"
            data-testid="voice-fallback-retry"
            onClick={onRetry}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Mic className="h-4 w-4" />
            再試一次語音
          </button>
        </div>
      )}
    </Modal>
  );
}
