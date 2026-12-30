"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import {
  configureRecognition,
  recognitionConstructor,
  speechErrorMessage,
  startRecognition,
  transcriptsFrom,
  type SpeechConstructor,
  type SpeechEngine,
} from "@/lib/voiceInput";

export function VoiceButton({
  onText,
  inputRef,
  compact = false,
  onFailure,
  retryRef,
}: {
  onText: (text: string) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  compact?: boolean;
  /** Optional fallback used only by the emergency triage screen. */
  onFailure?: (message: string) => void;
  retryRef?: React.MutableRefObject<(() => void) | null>;
}) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [notice, setNotice] = useState("");
  const engineRef = useRef<SpeechEngine | null>(null);
  const stoppingRef = useRef(false);

  function focusField() {
    inputRef?.current?.focus();
  }

  function fail(code: string) {
    const message = speechErrorMessage(code);
    setListening(false);
    setInterim("");
    if (!message) {
      if (onFailure) onFailure("語音輸入已中斷，沒有辨識到內容。");
      return;
    }
    setNotice(message);
    if (onFailure) {
      onFailure(message);
      return;
    }
    focusField();
  }

  function toggle() {
    if (listening && engineRef.current) {
      stoppingRef.current = true;
      try {
        engineRef.current.stop();
      } catch {
        setListening(false);
        if (onFailure) {
          const engine = engineRef.current;
          engine.onend?.();
        }
      }
      return;
    }
    const scope =
      typeof window === "undefined"
        ? null
        : (window as unknown as {
            SpeechRecognition?: SpeechConstructor;
            webkitSpeechRecognition?: SpeechConstructor;
          });
    const Ctor = recognitionConstructor(scope);
    if (!Ctor) {
      fail("unsupported");
      return;
    }
    let engine: SpeechEngine;
    if (onFailure) {
      try {
        engine = new Ctor();
      } catch {
        fail("start-failed");
        return;
      }
      stoppingRef.current = false;
      // Detach any previous opt-in session so late events cannot reopen the panel.
      if (engineRef.current) {
        engineRef.current.onresult = null;
        engineRef.current.onerror = null;
        engineRef.current.onend = null;
      }
    } else {
      engine = new Ctor();
    }
    configureRecognition(engine);

    let heardAny = false;
    let reported = false;
    let pendingInterim = "";
    const report = (code: string) => {
      if (!onFailure) {
        fail(code);
        return;
      }
      if (reported) return;
      reported = true;
      fail(code);
    };

    engine.onresult = (event) => {
      const heard = transcriptsFrom(event);
      setInterim(heard.interim);
      if (onFailure) {
        pendingInterim = heard.interim;
        if (heard.interim || heard.finalText) heardAny = true;
      }
      if (heard.finalText) {
        onText(heard.finalText);
        setInterim("");
      }
    };
    engine.onerror = (event) => {
      if (stoppingRef.current && event.error === "aborted") {
        stoppingRef.current = false;
        setListening(false);
        if (onFailure) {
          if (heardAny) {
            if (pendingInterim) {
              onText(pendingInterim);
              pendingInterim = "";
            }
          } else {
            report("aborted");
          }
          setInterim("");
          reported = true;
        }
        return;
      }
      report(event.error || "start-failed");
    };
    engine.onend = () => {
      stoppingRef.current = false;
      setListening(false);
      setInterim("");
      if (onFailure && !reported) {
        if (!heardAny) {
          reported = true;
          const message = speechErrorMessage("no-speech");
          setNotice(message);
          onFailure(message);
        } else if (pendingInterim) {
          onText(pendingInterim);
          pendingInterim = "";
        }
      }
    };
    const started = onFailure
      ? (() => {
          engineRef.current = engine;
          return startRecognition(engine);
        })()
      : startRecognition(engine);
    if (!started.ok) {
      setNotice(started.message);
      if (onFailure) {
        setListening(false);
        if (!reported) {
          reported = true;
          engine.onresult = null;
          engine.onerror = null;
          engine.onend = null;
          onFailure(started.message);
        }
        return;
      }
      focusField();
      return;
    }
    engineRef.current = engine;
    setNotice("");
    setListening(true);
  }

  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  useEffect(() => {
    if (!retryRef) return;
    retryRef.current = () => toggleRef.current();
    return () => {
      retryRef.current = null;
    };
  }, [retryRef]);

  return (
    <div className="inline-flex flex-col gap-1">
      <button
        type="button"
        aria-pressed={listening}
        onClick={toggle}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition ${
          compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
        } ${
          listening
            ? "border-brand-700 bg-brand-700 text-white"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        <Mic className={`h-3.5 w-3.5 ${listening ? "animate-pulse" : "text-brand-700"}`} />
        {listening ? "停止語音（聆聽中…）" : "語音輸入"}
      </button>
      {interim && <p className="text-[11px] text-brand-700">辨識中：{interim}</p>}
      {notice && (
        <p role="alert" className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900">
          {notice}
        </p>
      )}
    </div>
  );
}
