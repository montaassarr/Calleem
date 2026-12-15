"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import dynamic from "next/dynamic";
import { Fragment, useState } from "react";

import { AuthProvider } from "@/contexts/AuthContext";
import { ConfigProvider } from "@/contexts/ConfigContext";
import { TenantProvider } from "@/contexts/TenantContext";

// Demo build only (NEXT_PUBLIC_DEMO=1); the bundler drops this import from normal builds.
const DemoGate = process.env.NEXT_PUBLIC_DEMO === "1"
    ? dynamic(() => import("@/components/demo/DemoGate"), { ssr: false }) // the mock API only exists in the browser
    : Fragment;

export default function Providers({ children }: { children: React.ReactNode }) {
    const [queryClient] = useState(() => new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 60 * 1000,
                retry: 1,
            },
        },
    }));

    return (
        <QueryClientProvider client={queryClient}>
            <DemoGate>
                <AuthProvider>
                    <ConfigProvider>
                        <TenantProvider>
                            {children}
                        </TenantProvider>
                    </ConfigProvider>
                </AuthProvider>
            </DemoGate>
        </QueryClientProvider>
    );
}
