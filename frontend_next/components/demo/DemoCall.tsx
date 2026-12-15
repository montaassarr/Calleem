"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, PhoneOff } from "lucide-react";
import { createState, SAMPLE_CALL_ID } from "@/lib/demo/data";

const LINE_MS = 1800;

/** Replaces the live Vapi test call in the demo build: plays one scripted transcript, no audio. */
export default function DemoCall() {
    const [lines] = useState(() => createState().calls.find((c) => c.callId === SAMPLE_CALL_ID)?.messages ?? []);
    const [shown, setShown] = useState(0);
    const [playing, setPlaying] = useState(false);
    const endRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!playing) return;
        if (shown === lines.length) {
            setPlaying(false);
            return;
        }
        const timer = setTimeout(() => setShown(shown + 1), shown === 0 ? 400 : LINE_MS);
        return () => clearTimeout(timer);
    }, [playing, shown, lines.length]);

    useEffect(() => {
        if (shown > 0) endRef.current?.scrollIntoView({ block: "nearest" });
    }, [shown]);

    const toggle = () => {
        if (!playing) setShown(0);
        setPlaying(!playing);
    };

    return (
        <div className="mx-auto w-full max-w-md overflow-hidden rounded-[24px] border border-gray-100 bg-white p-6 shadow-[0_2px_15px_-4px_rgba(0,0,0,0.03)]">
            <h1 className="text-center text-2xl font-bold text-gray-900">Sample call</h1>
            <p className="mt-2 text-center text-sm text-gray-500">
                Scripted transcript, not a live call. No audio and no microphone.
            </p>
            <button
                onClick={toggle}
                className="mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#0a4c2f] text-lg font-semibold text-white transition-colors hover:bg-[#187848]"
            >
                {playing ? <PhoneOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                {playing ? "Stop" : shown ? "Play again" : "Play sample call"}
            </button>
            <div className="mt-6 flex h-[320px] flex-col gap-3 overflow-y-auto" aria-live="polite">
                {lines.slice(0, shown).map((line, i) => (
                    <div
                        key={i}
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                            line.role === "ai" ? "self-end bg-[#0a4c2f] text-white" : "self-start bg-[#f3f5f4] text-gray-900"
                        }`}
                    >
                        <span className="mb-0.5 block text-[11px] font-semibold opacity-70">{line.role === "ai" ? "AI receptionist" : "Caller"}</span>
                        {line.text}
                    </div>
                ))}
                <div ref={endRef} />
            </div>
        </div>
    );
}
