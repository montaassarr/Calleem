import { CallDetailPage } from "@/components/calls/CallDetailPage";

export default async function DashboardCallDetailPage({ params }: { params: Promise<{ callId: string }> }) {
    const { callId } = await params;
    return <CallDetailPage callId={callId} backHref="/dashboard/calls" backLabel="Back to calls" />;
}