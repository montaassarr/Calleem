"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

/** The demo's login page: one button, nothing to type. */
export default function DemoEntry() {
    const [entering, setEntering] = useState(false);

    const enter = () => {
        setEntering(true);
        // AuthContext restores a session from this token; the mock API answers with the demo owner.
        localStorage.setItem("access_token", "demo");
        window.location.assign("/dashboard");
    };

    return (
        <main className="w-full max-w-md rounded-[24px] bg-white p-8 text-center shadow-xl">
            <h1 className="text-2xl font-bold text-gray-900">Calleem demo</h1>
            <p className="mt-3 text-gray-600">
                The dashboard of an AI phone receptionist, shown with a made-up barbershop.
            </p>
            <button
                onClick={enter}
                disabled={entering}
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-[#0a4c2f] px-6 py-3.5 font-semibold text-white transition-colors hover:bg-[#187848] disabled:opacity-70"
            >
                {entering && <Loader2 className="h-4 w-4 animate-spin" />}
                Enter demo
            </button>
            <p className="mt-5 text-xs text-gray-500">
                Everything runs in your browser. Reload to reset the data.
            </p>
        </main>
    );
}
