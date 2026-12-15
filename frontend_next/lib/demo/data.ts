/**
 * Sample data for the demo build (NEXT_PUBLIC_DEMO=1): one made-up barbershop.
 * Nobody here is real. Phone numbers use the 555-01xx range, which is reserved for fiction.
 * Dates are built around today, in the visitor's own timezone, so the demo never looks stale.
 */
import { quotePrice } from '@/lib/pricing';
import type { BusinessConfig } from '@/lib/api/business-config';
import type { WalletHistoryEntry } from '@/lib/api/billing';
import type { DashboardOverview } from '@/lib/api/appointments';
import type { WhatsAppConversation } from '@/lib/api/whatsapp';
import type {
    AppointmentResponse,
    AppointmentStatus,
    CallDetailResponse,
    CallTranscriptMessage,
    ServiceResponse,
    UserResponse,
} from '@/lib/types';

export const TENANT_ID = 'demo-tenant';
export const SHOP_NAME = 'Sample Barbershop';
export const SHOP_ADDRESS = '12 Example Street, Sampletown';
export const SHOP_PHONE = '+12025550100';
export const AGENT_NAME = 'Sam';
const ASSISTANT_ID = 'demo-assistant';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DEFAULT_DURATION = 30;

/** Minutes each service takes; the real API keeps no duration on services either. */
const DURATIONS: Record<string, number> = {
    Haircut: 30,
    'Beard trim': 20,
    'Haircut and beard': 45,
    'Kids haircut': 25,
    'Hot towel shave': 30,
    'Hair color': 45,
};

const CLIENTS: [name: string, phone: string][] = [
    ['Alex R.', '+12025550101'],
    ['Jamie T.', '+12025550102'],
    ['Sam W.', '+12025550103'],
    ['Chris P.', '+12025550104'],
    ['Robin L.', '+12025550105'],
    ['Taylor B.', '+12025550106'],
    ['Morgan D.', '+12025550107'],
    ['Casey N.', '+12025550108'],
    ['Jordan F.', '+12025550109'],
    ['Riley K.', '+12025550110'],
    ['Quinn S.', '+12025550111'],
];

export const DEMO_USER: UserResponse = {
    id: 'demo-user',
    username: 'demo',
    email: 'demo@example.com',
    full_name: 'Demo Owner',
    role: 'owner',
    business_id: TENANT_ID,
    tenant_id: TENANT_ID,
    permissions: [],
    active: true,
    approval_status: 'approved',
    created_at: '2026-01-05T09:00:00.000Z',
};

export interface DemoState {
    appointments: AppointmentResponse[];
    services: ServiceResponse[];
    calls: CallDetailResponse[];
    config: BusinessConfig;
    personality: { system_prompt: string; first_message: string; model: string; temperature: number; max_tokens: number };
    voice: { provider: string; voiceId: string; speed: number };
    language: string;
    faqs: { question: string; answer: string }[];
    enabledTools: string[];
    transferNumber: string | null;
    fallbackNumber: string | null;
    phoneConnected: boolean;
    whatsappConnected: boolean;
}

/** Local date `offset` days from `now`, at the given time. */
function at(now: Date, offset: number, hour: number, minute = 0): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute);
}

function appointment(
    id: string,
    start: Date,
    service: string,
    client: [string, string],
    status: AppointmentStatus,
    extra: Partial<AppointmentResponse> = {},
): AppointmentResponse {
    const duration = DURATIONS[service] ?? DEFAULT_DURATION;
    const iso = start.toISOString();
    return {
        id,
        business_id: TENANT_ID,
        location_id: 'demo-location',
        client_name: client[0],
        client_phone: client[1],
        service,
        datetime: iso,
        start_time: iso,
        end_time: new Date(start.getTime() + duration * 60_000).toISOString(),
        duration_minutes: duration,
        status,
        source: 'api',
        created_at: iso,
        updated_at: iso,
        ...extra,
    };
}

/**
 * Regular bookings: one or two a day from two months back to a week ahead, fewer before that, five today.
 * No slot touches noon (kept for the sample calls) or 2 PM (the Chat Test suggests booking it).
 */
function seedAppointments(now: Date): AppointmentResponse[] {
    const names = Object.keys(DURATIONS);
    const result: AppointmentResponse[] = [];
    let n = 0;

    const add = (offset: number, hour: number, minute: number) => {
        const start = at(now, offset, hour, minute);
        const past = start.getTime() < now.getTime();
        const status: AppointmentStatus =
            n % 13 === 7 ? 'cancelled' : past ? (n % 17 === 11 ? 'no_show' : 'completed') : 'confirmed';
        result.push(appointment(`apt-${n}`, start, names[(n * 5) % names.length], CLIENTS[(n * 3) % CLIENTS.length], status));
        n += 1;
    };

    for (let offset = -165; offset < -62; offset += 2) add(offset, 10 + (n % 5), 0);
    for (let offset = -62; offset <= 7; offset += 1) {
        const sunday = at(now, offset, 12).getDay() === 0;
        const slots: [number, number][] = sunday ? [[10, 30], [13, 0]] : [[9, 30], [11, 0], [13, 0], [15, 0], [16, 30]];
        const count = offset === 0 ? slots.length : offset % 3 === 0 ? 1 : 2;
        for (let i = 0; i < count; i += 1) add(offset, ...slots[(i * (sunday ? 1 : 2) + Math.abs(offset)) % slots.length]);
    }
    return result;
}

type Line = [role: 'ai' | 'client', text: string];

interface CallScript {
    daysAgo: number;
    hour: number;
    minute: number;
    client: number | null;
    seconds: number;
    endedReason: string;
    summary: string;
    /** Days from today of the booking this call made, always at noon (regular bookings never use that slot). */
    booksDay?: number;
    service?: string;
    lines: (day: string) => Line[];
}

const GREETING: Line = ['ai', `Thanks for calling ${SHOP_NAME}. This is ${AGENT_NAME}, the AI receptionist. How can I help?`];

const CALL_SCRIPTS: CallScript[] = [
    {
        daysAgo: 1, hour: 18, minute: 42, client: 0, seconds: 74, endedReason: 'customer-ended-call',
        summary: 'Booked a haircut', booksDay: 2, service: 'Haircut',
        lines: (day) => [
            GREETING,
            ['client', `Hi, can I get a haircut on ${day}?`],
            ['ai', 'Sure. What time works for you?'],
            ['client', 'Around noon.'],
            ['ai', `${day} at 12 PM is free. What name should I put it under?`],
            ['client', 'Alex.'],
            ['ai', `Done, Alex. You're booked for a haircut on ${day} at 12 PM. You'll get a text with the details.`],
            ['client', 'Great, thanks.'],
        ],
    },
    {
        daysAgo: 1, hour: 11, minute: 5, client: 3, seconds: 38, endedReason: 'customer-ended-call',
        summary: 'Asked about prices',
        lines: () => [
            GREETING,
            ['client', 'How much is a haircut with a beard trim?'],
            ['ai', 'Haircut and beard is 35 dollars and takes about 45 minutes. Would you like to book one?'],
            ['client', "Not right now, I'll call back."],
            ['ai', 'No problem. Have a good day.'],
        ],
    },
    {
        daysAgo: 2, hour: 20, minute: 15, client: 4, seconds: 81, endedReason: 'customer-ended-call',
        summary: 'Booked after closing time', booksDay: 3, service: 'Haircut and beard',
        lines: (day) => [
            GREETING,
            ['client', 'Are you still open?'],
            ['ai', "We're closed for today, but I can book you in. When would you like to come?"],
            ['client', `${day} at lunch, for a haircut and beard.`],
            ['ai', `${day} at 12 PM is open. May I have your name?`],
            ['client', "It's Robin."],
            ['ai', `Thanks, Robin. Haircut and beard on ${day} at 12 PM. A confirmation text is on its way.`],
            ['client', 'Perfect, bye.'],
        ],
    },
    {
        daysAgo: 3, hour: 14, minute: 30, client: 6, seconds: 29, endedReason: 'assistant-forwarded-call',
        summary: 'Asked for a person, call transferred',
        lines: () => [
            GREETING,
            ['client', "I need to change my appointment. Can I speak to someone?"],
            ['ai', "Of course. I'll put you through to the shop now."],
        ],
    },
    {
        daysAgo: 4, hour: 9, minute: 50, client: 7, seconds: 33, endedReason: 'customer-ended-call',
        summary: 'Asked for the address and hours',
        lines: () => [
            GREETING,
            ['client', 'Where are you, and when do you close?'],
            ['ai', `We're at ${SHOP_ADDRESS}. We close at 6 PM on weekdays, and 3 PM on Sundays.`],
            ['client', 'Thanks.'],
        ],
    },
    {
        daysAgo: 5, hour: 16, minute: 20, client: 9, seconds: 67, endedReason: 'customer-ended-call',
        summary: 'Booked a kids haircut', booksDay: 5, service: 'Kids haircut',
        lines: (day) => [
            GREETING,
            ['client', `Do you have anything for a kids haircut on ${day}?`],
            ['ai', `Yes, ${day} at 12 PM. It's 18 dollars. Shall I book it?`],
            ['client', 'Yes please, under Riley.'],
            ['ai', `All set, Riley. Kids haircut on ${day} at 12 PM.`],
            ['client', 'Thank you!'],
        ],
    },
    {
        daysAgo: 6, hour: 13, minute: 10, client: null, seconds: 41, endedReason: 'customer-ended-call',
        summary: 'Test call from the dashboard',
        lines: () => [
            GREETING,
            ['client', 'This is a test. What services do you offer?'],
            ['ai', 'Haircuts, beard trims, kids haircuts and hot towel shaves. Would you like a price?'],
            ['client', 'No, that works. Thanks.'],
        ],
    },
    {
        daysAgo: 8, hour: 19, minute: 5, client: 10, seconds: 12, endedReason: 'silence-timed-out',
        summary: 'Caller said nothing',
        lines: () => [GREETING, ['ai', 'Are you still there?']],
    },
];

const weekday = (date: Date) => date.toLocaleDateString('en-US', { weekday: 'long' });

function seedCalls(now: Date): { calls: CallDetailResponse[]; booked: AppointmentResponse[] } {
    const booked: AppointmentResponse[] = [];
    const calls = CALL_SCRIPTS.map((script, i): CallDetailResponse => {
        const start = at(now, -script.daysAgo, script.hour, script.minute);
        const client = script.client === null ? null : CLIENTS[script.client];
        let day = '';
        if (script.booksDay !== undefined && script.service && client) {
            const visit = at(now, script.booksDay, 12);
            day = weekday(visit);
            booked.push(
                appointment(`apt-call-${i}`, visit, script.service, client, 'confirmed', {
                    source: 'phone_call',
                    notes: 'Booked by the AI receptionist',
                    created_at: start.toISOString(),
                    updated_at: start.toISOString(),
                }),
            );
        }
        const lines = script.lines(day);
        const step = (script.seconds * 1000) / lines.length;
        return {
            callId: `demo-call-${i + 1}`,
            clientPhoneNumber: client?.[1] ?? null,
            ourPhoneNumber: client ? SHOP_PHONE : null,
            createdAt: start.toISOString(),
            durationSeconds: script.seconds,
            status: 'ended',
            endedReason: script.endedReason,
            assistantId: ASSISTANT_ID,
            messages: lines.map(([role, text], j): CallTranscriptMessage => ({
                role,
                text,
                timestamp: new Date(start.getTime() + step * j).toISOString(),
            })),
        };
    });
    return { calls, booked };
}

/** One-line summary shown next to each call on the dashboard home. */
export function callSummary(callId: string): string | undefined {
    return CALL_SCRIPTS[Number(callId.replace('demo-call-', '')) - 1]?.summary;
}

/** WhatsApp chats shown under the (sample) connected number. */
export function sampleChats(now = new Date()): WhatsAppConversation[] {
    const time = (minute: number) => at(now, -1, 17, minute).toISOString();
    return [
        {
            id: 'demo-chat-1',
            customer_name: 'Quinn S.',
            customer_phone: '+12025550111',
            updated_at: time(21),
            transcript: [
                { role: 'customer', text: 'Hi, how much is a beard trim?', at: time(20) },
                { role: 'assistant', text: 'A beard trim is $15. Would you like to book one?', at: time(20), tools: ['getAvailableServices'] },
                { role: 'customer', text: 'Maybe next week, thanks.', at: time(21) },
            ],
        },
    ];
}

/** The call played on the Test Call page. */
export const SAMPLE_CALL_ID = 'demo-call-1';

function service(id: string, name: string, description: string, price: number, active = true): ServiceResponse {
    return { id, name, description, price, active, created_at: DEMO_USER.created_at, updated_at: DEMO_USER.created_at };
}

export function createState(now = new Date()): DemoState {
    const { calls, booked } = seedCalls(now);
    const weekdayHours = { start: '09:00', end: '18:00', enabled: true };
    return {
        appointments: [...seedAppointments(now), ...booked],
        services: [
            service('svc-1', 'Haircut', 'Wash, cut and style.', 25),
            service('svc-2', 'Beard trim', 'Shape and line up.', 15),
            service('svc-3', 'Haircut and beard', 'Full cut plus beard trim.', 35),
            service('svc-4', 'Kids haircut', 'For children under 12.', 18),
            service('svc-5', 'Hot towel shave', 'Straight razor shave.', 22),
            service('svc-6', 'Hair color', 'Single colour.', 45, false),
        ],
        calls,
        config: {
            business_id: TENANT_ID,
            business_name: SHOP_NAME,
            business_email: 'hello@example.com',
            business_phone: SHOP_PHONE,
            business_location: 'Sampletown',
            business_address: SHOP_ADDRESS,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            currency: 'USD',
            business_hours: {
                monday: weekdayHours,
                tuesday: weekdayHours,
                wednesday: weekdayHours,
                thursday: weekdayHours,
                friday: weekdayHours,
                saturday: weekdayHours,
                sunday: { start: '10:00', end: '15:00', enabled: true },
            },
            services: [],
            ai_config: {},
            whatsapp_config: {},
            is_configured: true,
        },
        personality: {
            first_message: GREETING[1],
            system_prompt: `You are ${AGENT_NAME}, the receptionist of ${SHOP_NAME}. Be friendly and brief. Answer questions about services, prices, hours and the address. Check availability before you book, and always ask for a name.`,
            model: 'gpt-4o-mini',
            temperature: 0.7,
            max_tokens: 525,
        },
        voice: { provider: 'vapi', voiceId: 'Elliot', speed: 1 },
        language: 'en',
        faqs: [
            { question: 'Do you take walk-ins?', answer: 'Yes, when a chair is free. Booking is safer.' },
            { question: 'How can I pay?', answer: 'Cash or card, at the shop.' },
            { question: 'Is there parking?', answer: 'Yes, on the street in front of the shop.' },
        ],
        enabledTools: BUILT_IN_TOOLS.map((tool) => tool.id),
        transferNumber: '+12025550120',
        fallbackNumber: null,
        phoneConnected: true,
        whatsappConnected: true,
    };
}

/** Same tools as backend/services/vapi_service.py: get_built_in_tools(). */
export const BUILT_IN_TOOLS = [
    { id: 'get_current_datetime', name: 'Get Current Date Time', description: 'Fetch current date and time in the tenant business timezone', category: 'information', config: { function: { name: 'getCurrentDateTime' } } },
    { id: 'check_availability', name: 'Check Availability', description: 'Check available appointment slots for a given date', category: 'scheduling', config: { function: { name: 'checkAvailability' } } },
    { id: 'book_appointment', name: 'Book Appointment', description: 'Book an appointment for the caller', category: 'scheduling', config: { function: { name: 'bookAppointment' } } },
    { id: 'get_available_services', name: 'Get Available Services', description: 'Fetch the current list of services offered by the business', category: 'information', config: { function: { name: 'getAvailableServices' } } },
    { id: 'get_business_location', name: 'Get Business Location', description: 'Fetch the exact current business location/address', category: 'information', config: { function: { name: 'getBusinessLocation' } } },
    { id: 'transfer_call', name: 'Transfer Call', description: 'Put urgent calls through to your phone (set the number on the AI Receptionist page first)', category: 'call_control', config: {} },
    { id: 'end_call', name: 'End Call', description: 'End the current call', category: 'call_control', config: {} },
];

export const LANGUAGES = [
    { id: 'en', label: 'English', native_label: 'English' },
    { id: 'ar-TN', label: 'Tunisian Arabic (Derja)', native_label: 'تونسي' },
];

/** A short part of the voice list the backend falls back to. */
export const VOICE_PROVIDERS = [
    {
        id: 'vapi',
        name: 'Vapi Voices',
        description: 'Curated high-quality voices - Recommended',
        voices: [
            { id: 'Elliot', name: 'Elliot', gender: 'male', accent: 'American' },
            { id: 'Lily', name: 'Lily', gender: 'female', accent: 'American' },
            { id: 'Savannah', name: 'Savannah', gender: 'female', accent: 'American' },
            { id: 'Harry', name: 'Harry', gender: 'male', accent: 'British' },
        ],
    },
    {
        id: '11labs',
        name: 'ElevenLabs',
        description: 'High-quality AI voices with emotion',
        voices: [
            { id: 'demo-sarah', name: 'Sarah', gender: 'female', accent: 'American' },
            { id: 'demo-daniel', name: 'Daniel', gender: 'male', accent: 'British' },
        ],
    },
];

// ---------------------------------------------------------------- logic the API would run

/** Adds a confirmed booking, like POST /appointments/. */
export function addAppointment(
    state: DemoState,
    input: { client_name: string; client_phone: string; service: string; datetime: string; duration_minutes?: number; notes?: string; source?: string },
): AppointmentResponse {
    const start = new Date(input.datetime);
    const duration = input.duration_minutes ?? DURATIONS[input.service] ?? DEFAULT_DURATION;
    const now = new Date().toISOString();
    const created = appointment(`apt-new-${crypto.randomUUID()}`, start, input.service, [input.client_name, input.client_phone], 'confirmed', {
        duration_minutes: duration,
        end_time: new Date(start.getTime() + duration * 60_000).toISOString(),
        source: input.source ?? 'api',
        notes: input.notes,
        created_at: now,
        updated_at: now,
    });
    state.appointments.push(created);
    return created;
}

/** Changes a booking; moving it keeps start, end and datetime in step. */
export function updateAppointment(state: DemoState, id: string, changes: Partial<AppointmentResponse>): AppointmentResponse | undefined {
    const found = state.appointments.find((a) => a.id === id);
    if (!found) return undefined;
    Object.assign(found, changes, { updated_at: new Date().toISOString() });
    const start = new Date(found.datetime);
    found.start_time = found.datetime = start.toISOString();
    found.end_time = new Date(start.getTime() + found.duration_minutes * 60_000).toISOString();
    return found;
}

/** Why a slot can't be booked, or null when it is free. */
export function slotProblem(state: DemoState, start: Date, minutes = DEFAULT_DURATION): string | null {
    const day = DAY_NAMES[start.getDay()];
    const hours = state.config.business_hours[day];
    if (!hours?.enabled) return `we're closed on ${weekday(start)}`;
    const time = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
    if (time < hours.start || time >= hours.end) return `we're open ${hours.start} to ${hours.end} on ${weekday(start)}`;
    const end = start.getTime() + minutes * 60_000;
    const taken = state.appointments.some(
        (a) => ['confirmed', 'pending'].includes(a.status) && Date.parse(a.start_time) < end && Date.parse(a.end_time) > start.getTime(),
    );
    return taken ? 'that time is already booked' : null;
}

/** Revenue and bookings, counted like GET /appointments/stats/overview. */
export function overview(state: DemoState, now = new Date()): DashboardOverview {
    const prices = new Map(state.services.map((s) => [s.name.toLowerCase(), s.price]));
    const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
    const days = Array.from({ length: 7 }, (_, i) => at(now, i - 6, 0));
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const tomorrow = at(now, 1, 0);

    const counted = state.appointments
        .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
        .map((a) => ({ when: new Date(a.datetime), price: prices.get(a.service.toLowerCase()) ?? 0 }))
        .filter((a) => a.when < nextMonth);
    const between = (from: Date, to: Date) => counted.filter((a) => a.when >= from && a.when < to);
    const sum = (list: { price: number }[]) => list.reduce((total, a) => total + a.price, 0);

    const thisMonth = between(months[5], nextMonth);
    const lastMonth = sum(between(months[4], months[5]));
    return {
        currency: state.config.currency || 'USD',
        revenue: {
            this_month: sum(thisMonth),
            last_month: lastMonth,
            change_pct: lastMonth > 0 ? Math.round(((sum(thisMonth) - lastMonth) / lastMonth) * 100) : null,
            unpriced_appointments: thisMonth.filter((a) => !a.price).length,
        },
        bookings: {
            '7days': days.map((d, i) => ({ label: weekday(d)[0], count: between(d, days[i + 1] ?? tomorrow).length })),
            '1month': [0, 1, 2, 3].map((i) => ({ label: `W${i + 1}`, count: between(at(now, i * 7 - 27, 0), at(now, i * 7 - 20, 0)).length })),
            all: months.map((m, i) => ({
                label: m.toLocaleDateString('en-US', { month: 'short' }),
                count: between(m, months[i + 1] ?? nextMonth).length,
            })),
        },
    };
}

const PLAN = { calls: 300, avg_minutes: 3 };

/** Prepaid minutes: the monthly plan minus the sample calls. */
export function wallet(state: DemoState, now = new Date()) {
    const quote = quotePrice(PLAN.calls, PLAN.avg_minutes);
    const minutes = (calls: CallDetailResponse[]) => calls.reduce((total, c) => total + c.durationSeconds / 60, 0);
    const monthCalls = state.calls.filter((c) => {
        const when = new Date(c.createdAt ?? 0);
        return when.getFullYear() === now.getFullYear() && when.getMonth() === now.getMonth();
    });
    return {
        tenant_id: TENANT_ID,
        minutes_balance: quote.minutes - minutes(state.calls),
        plan: 'monthly',
        plan_name: 'Monthly plan',
        period_end: at(now, 18, 9).toISOString(),
        calls_paused: false,
        low_balance: false,
        enforcement_enabled: true,
        billing_exempt: false,
        fallback_number: state.fallbackNumber,
        plan_calls: PLAN.calls,
        plan_avg_minutes: PLAN.avg_minutes,
        plan_minutes: quote.minutes,
        plan_price_usd: quote.price,
        plan_next: null,
        has_subscription: true,
        this_month: { calls: monthCalls.length, minutes: minutes(monthCalls) },
        checkout: { provider: 'invoice' as const, topups: [], topup_price_per_minute_usd: 0.2 },
    };
}

export function walletHistory(state: DemoState, now = new Date()): WalletHistoryEntry[] {
    const none = { source: 'vapi', plan: null, reference: null, note: null, duration_seconds: null };
    return [
        ...state.calls.map((c): WalletHistoryEntry => ({
            ...none,
            type: 'call',
            minutes: -c.durationSeconds / 60,
            duration_seconds: c.durationSeconds,
            created_at: c.createdAt ?? '',
        })),
        {
            ...none,
            type: 'credit',
            source: 'manual',
            plan: 'monthly',
            minutes: quotePrice(PLAN.calls, PLAN.avg_minutes).minutes,
            created_at: at(now, -12, 9).toISOString(),
        },
    ];
}

// ---------------------------------------------------------------- keeping changes until reload

const STORAGE_KEY = 'calleem-demo-state';

/**
 * Some dashboard buttons open the next page with a full page load. The state lives in sessionStorage
 * so a booking survives that, and a reload (or a new tab) starts again from the sample data.
 */
export function loadState(): DemoState {
    const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const saved = navigation?.type === 'reload' ? null : sessionStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as DemoState) : createState();
}

export function saveState(state: DemoState): void {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
