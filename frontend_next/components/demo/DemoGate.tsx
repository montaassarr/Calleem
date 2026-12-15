"use client";

import { useEffect, useState } from "react";
import { startDemoApi } from "@/lib/demo/browser";

/** Demo build only: waits for the mock API before any page can call it, and labels every page. */
export default function DemoGate({ children }: { children: React.ReactNode }) {
    const [status, setStatus] = useState<"starting" | "ready" | "failed">("starting");

    useEffect(() => {
        startDemoApi().then(
            () => setStatus("ready"),
            () => setStatus("failed"),
        );
    }, []);

    return (
        <>
            {status === "ready" ? (
                children
            ) : (
                <div className="min-h-screen flex items-center justify-center bg-[#f3f5f4] p-6 text-center text-gray-600">
                    {status === "starting"
                        ? "Starting the demo…"
                        : "The demo needs service workers, which this browser blocks. Try a normal (not private) window."}
                </div>
            )}
            {/* On phones the dashboard has no header bar, so make room for the label above page and dialog titles. */}
            <style>{"@media (max-width: 767px) { main.h-full { padding-top: 2.75rem } [role=dialog] { padding-top: 2.5rem } }"}</style>
            <p className="fixed left-1/2 top-2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-full bg-gray-900 px-3 py-1 text-[11px] font-semibold text-white shadow-md pointer-events-none">
                Demo · sample data
            </p>
        </>
    );
}
