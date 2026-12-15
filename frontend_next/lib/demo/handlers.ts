/** Mock API for the demo build: every endpoint the dashboard calls, answered from the sample data. */
import { http, HttpResponse, type HttpResponseResolver } from 'msw/http';
import {
    addAppointment,
    BUILT_IN_TOOLS,
    callSummary,
    DEMO_USER,
    LANGUAGES,
    loadState,
    overview,
    sampleChats,
    saveState,
    SHOP_PHONE,
    slotProblem,
    updateAppointment,
    VOICE_PROVIDERS,
    wallet,
    walletHistory,
    type DemoState,
} from './data';
import { chatReply, resetChat } from './chat';

/** next.config.mjs points every API call of the demo build here. */
const ROOT = '/demo-api';
const V1 = `${ROOT}/api/v1`;

type Ctx = { state: DemoState; url: URL; params: Record<string, string>; body: any };

const state = loadState();

/** Wraps a handler: parses the body, and saves the state after anything that can change it. */
const route = (handle: (ctx: Ctx) => unknown): HttpResponseResolver => async ({ request, params }) => {
    const text = request.method === 'GET' ? '' : await request.text();
    const body = text ? JSON.parse(text) : {};
    const result = handle({ state, url: new URL(request.url), params: params as Record<string, string>, body });
    if (request.method !== 'GET') saveState(state);
    return result === undefined
        ? HttpResponse.json({ detail: 'Not found in the demo' }, { status: 404 })
        : HttpResponse.json(result as any);
};

const OK = { success: true };

const assistant = (s: DemoState) => ({
    configured: true,
    assistant_id: 'demo-assistant',
    name: s.config.business_name,
    first_message: s.personality.first_message,
    voice: s.voice,
    model: { provider: 'openai', model: s.personality.model },
});

const phoneStatus = (s: DemoState) => ({
    has_phone: s.phoneConnected,
    phone_number: s.phoneConnected ? SHOP_PHONE : undefined,
    provider: 'twilio',
    is_active: s.phoneConnected,
});

const whatsappStatus = (s: DemoState) => ({
    configured: s.whatsappConnected,
    status: s.whatsappConnected ? 'connected' : 'not_configured',
    phone_number: s.whatsappConnected ? SHOP_PHONE : null,
    verified_name: s.config.business_name,
    phone_number_id: 'demo',
    waba_id: null,
    uses_own_token: false,
    has_app_secret: false,
    connected_at: null,
    last_message_at: sampleChats()[0].updated_at,
    platform_ready: true,
    webhook_url: '',
    verify_token: null,
});

const transfer = (s: DemoState) => ({
    transfer_phone_number: s.transferNumber,
    active: !!s.transferNumber && s.enabledTools.includes('transfer_call'),
});

const callRow = ({ callId, createdAt, clientPhoneNumber, durationSeconds, status, endedReason }: DemoState['calls'][number]) => ({
    callId,
    createdAt,
    clientPhoneNumber,
    durationSeconds,
    status,
    endedReason,
});

export const handlers = [
    // Session
    http.get(`${V1}/users/me`, route(() => DEMO_USER)),
    http.post(`${V1}/monitoring/:kind`, route(() => OK)),

    // Appointments
    http.get(`${V1}/appointments/`, route(({ state, url }) => {
        const limit = Number(url.searchParams.get('limit') ?? Infinity);
        const status = url.searchParams.get('status');
        return state.appointments
            .filter((a) => !status || a.status === status)
            // Latest first (the real API sorts the other way), so a visitor sees a new booking without scrolling.
            .sort((a, b) => b.datetime.localeCompare(a.datetime))
            .slice(0, limit);
    })),
    http.get(`${V1}/appointments/stats/overview`, route(({ state }) => overview(state))),
    http.get(`${V1}/appointments/availability/check`, route(({ state, url }) => {
        const start = new Date(`${url.searchParams.get('date')}T${url.searchParams.get('time')}`);
        const minutes = Number(url.searchParams.get('duration_minutes') ?? 30);
        const problem = slotProblem(state, start, minutes);
        return { available: !problem, requested_datetime: start.toISOString(), duration_minutes: minutes, reason: problem ?? 'Available' };
    })),
    http.post(`${V1}/appointments/`, route(({ state, body }) => addAppointment(state, body))),
    http.put(`${V1}/appointments/:id`, route(({ state, params, body }) => updateAppointment(state, params.id, body))),
    http.post(`${V1}/appointments/:id/cancel`, route(({ state, params }) => updateAppointment(state, params.id, { status: 'cancelled' }))),
    http.delete(`${V1}/appointments/:id`, route(({ state, params }) => {
        state.appointments = state.appointments.filter((a) => a.id !== params.id);
        return OK;
    })),

    // Services
    http.get(`${V1}/services/`, route(({ state, url }) =>
        state.services.filter((s) => s.active || url.searchParams.get('active_only') !== 'true'),
    )),
    http.post(`${V1}/services/`, route(({ state, body }) => {
        const now = new Date().toISOString();
        const created = { active: true, ...body, id: `svc-${crypto.randomUUID()}`, created_at: now, updated_at: now };
        state.services.push(created);
        return created;
    })),
    http.put(`${V1}/services/:id`, route(({ state, params, body }) => {
        const found = state.services.find((s) => s.id === params.id);
        return found && Object.assign(found, body);
    })),
    http.delete(`${V1}/services/:id`, route(({ state, params }) => {
        state.services = state.services.filter((s) => s.id !== params.id);
        return OK;
    })),

    // Calls (lib/api/calls.ts uses /api, not /api/v1)
    http.get(`${ROOT}/api/calls`, route(({ state, url }) => {
        const page = Number(url.searchParams.get('page') ?? 1);
        const limit = Number(url.searchParams.get('limit') ?? 10);
        return { items: state.calls.slice((page - 1) * limit, page * limit).map(callRow), page, limit, hasMore: state.calls.length > page * limit };
    })),
    http.get(`${ROOT}/api/calls/:id`, route(({ state, params }) => state.calls.find((c) => c.callId === params.id))),
    http.get(`${V1}/conversations/`, route(({ state, url }) =>
        state.calls.slice(0, Number(url.searchParams.get('limit') ?? 50)).map((c) => ({
            id: c.callId,
            customer_number: c.clientPhoneNumber ?? 'Web call',
            summary: callSummary(c.callId),
            duration_seconds: c.durationSeconds,
            status: 'completed',
            created_at: c.createdAt,
            updated_at: c.createdAt,
        })),
    )),

    // Business settings
    http.get(`${V1}/admin/config`, route(({ state }) => state.config)),
    http.put(`${V1}/admin/config`, route(({ state, body }) => Object.assign(state.config, body))),

    // Voice agent
    http.get(`${V1}/assistant/me`, route(({ state }) => assistant(state))),
    http.get(`${V1}/assistant/me/personality`, route(({ state }) => state.personality)),
    http.put(`${V1}/assistant/me/personality`, route(({ state, body }) => Object.assign(state.personality, body))),
    http.get(`${V1}/voice-providers`, route(() => ({ providers: VOICE_PROVIDERS }))),
    http.get(`${V1}/assistant/me/voice`, route(({ state }) => ({ configured: true, voice: state.voice, language: state.language }))),
    http.put(`${V1}/assistant/me/voice`, route(({ state, body }) => {
        state.voice = { provider: body.provider, voiceId: body.voice_id, speed: body.speed };
        return OK;
    })),
    http.get(`${V1}/assistant/me/language`, route(({ state }) => ({ language: state.language, options: LANGUAGES }))),
    http.put(`${V1}/assistant/me/language`, route(({ state, body }) => {
        state.language = body.language;
        return OK;
    })),
    http.get(`${V1}/assistant/me/knowledge-base`, route(({ state }) => ({ documents: [], faqs: state.faqs }))),
    http.post(`${V1}/assistant/me/knowledge-base/faq`, route(({ state, body }) => {
        state.faqs = body;
        return { success: true, added: body.length };
    })),
    http.get(`${V1}/tools/built-in`, route(() => ({ tools: BUILT_IN_TOOLS }))),
    http.get(`${V1}/assistant/me/tools`, route(({ state }) => ({ tools: state.enabledTools.map((id) => ({ id, tool_id: id })) }))),
    http.post(`${V1}/assistant/me/tools/:id/enable`, route(({ state, params }) => {
        state.enabledTools = [...new Set([...state.enabledTools, params.id])];
        return OK;
    })),
    http.delete(`${V1}/assistant/me/tools/:id`, route(({ state, params }) => {
        state.enabledTools = state.enabledTools.filter((id) => id !== params.id);
        return OK;
    })),
    http.get(`${V1}/assistant/me/transfer-number`, route(({ state }) => transfer(state))),
    http.put(`${V1}/assistant/me/transfer-number`, route(({ state, body }) => {
        state.transferNumber = body.transfer_phone_number || null;
        return transfer(state);
    })),

    // Phone number: typed credentials are dropped, the sample number just comes back
    http.get(`${V1}/phone-numbers/status/:tenant`, route(({ state }) => phoneStatus(state))),
    http.post(`${V1}/phone-numbers/:action/:tenant`, route(({ state }) => {
        state.phoneConnected = true;
        return { success: true, synced: true, phone_number: SHOP_PHONE };
    })),
    http.delete(`${V1}/phone-numbers/:tenant`, route(({ state }) => {
        state.phoneConnected = false;
        return OK;
    })),

    // WhatsApp and the Chat Test
    http.get(`${V1}/whatsapp/status`, route(({ state }) => whatsappStatus(state))),
    http.put(`${V1}/whatsapp/connection`, route(({ state }) => {
        state.whatsappConnected = true;
        return whatsappStatus(state);
    })),
    http.delete(`${V1}/whatsapp/connection`, route(({ state }) => {
        state.whatsappConnected = false;
        return OK;
    })),
    http.get(`${V1}/whatsapp/conversations`, route(() => sampleChats())),
    http.post(`${V1}/whatsapp/test-chat`, route(({ state, body }) => chatReply(state, body.session_id, body.message))),
    http.delete(`${V1}/whatsapp/test-chat/:session`, route(({ params }) => {
        resetChat(params.session);
        return OK;
    })),

    // Billing
    http.get(`${V1}/billing/dashboard-summary`, route(({ state }) => ({ wallet: wallet(state) }))),
    http.get(`${V1}/billing/wallet`, route(({ state }) => wallet(state))),
    http.get(`${V1}/billing/history`, route(({ state }) => {
        const entries = walletHistory(state);
        return { entries, page: 1, limit: 20, total: entries.length, has_more: false };
    })),
    http.put(`${V1}/billing/fallback-number`, route(({ state, body }) => {
        state.fallbackNumber = body.fallback_number || null;
        return wallet(state);
    })),

    // Chat widget on the contact page
    http.post(`${V1}/chat/init`, route(() => ({ session_id: 'demo', welcome_message: 'The assistant is switched off in this demo.' }))),
    http.post(`${V1}/chat/message`, route(() => ({ session_id: 'demo', response: 'The assistant is switched off in this demo.' }))),

    // Anything else fails loudly instead of reaching a server
    http.all(`${ROOT}/*`, ({ request }) => {
        console.error(`Demo API has no answer for ${request.method} ${request.url}`);
        return HttpResponse.json({ detail: 'Not available in the demo' }, { status: 404 });
    }),
];
