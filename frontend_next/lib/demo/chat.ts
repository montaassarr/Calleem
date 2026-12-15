/**
 * Scripted replies for the Chat Test page in the demo build. No AI model runs: a few keyword rules
 * answer from the sample data and really add the booking to it.
 */
import type { TestChatReply } from '@/lib/api/whatsapp';
import { addAppointment, SHOP_NAME, slotProblem, type DemoState } from './data';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

interface Pending {
    start: Date;
    service: string;
}

const pending = new Map<string, Pending>();

export function resetChat(sessionId: string): void {
    pending.delete(sessionId);
}

const show = (date: Date) =>
    date.toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' }).replace(' at ', ', ');

/** Reads "tomorrow at 2pm" or "friday 14:30". Null when the day or the time is missing. */
export function parseWhen(text: string, now = new Date()): Date | null {
    const lower = text.toLowerCase();
    const named = DAYS.findIndex((d) => lower.includes(d));
    let offset: number;
    if (lower.includes('today')) offset = 0;
    else if (lower.includes('tomorrow')) offset = 1;
    else if (named >= 0) offset = (named - now.getDay() + 7) % 7 || 7;
    else return null;

    const time = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ?? lower.match(/\b(\d{1,2}):(\d{2})\b/) ?? (lower.includes('noon') ? ['', '12'] : null);
    if (!time) return null;
    let hour = Number(time[1]);
    if (time[3] === 'pm' && hour < 12) hour += 12;
    if (time[3] === 'am' && hour === 12) hour = 0;
    const minute = Number(time[2] ?? 0);
    if (hour > 23 || minute > 59) return null;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute);
}

export function chatReply(state: DemoState, sessionId: string, message: string): TestChatReply {
    const say = (response: string, tools: string[] = [], appointmentId: string | null = null): TestChatReply => ({
        response,
        tools_used: tools,
        appointment_id: appointmentId,
    });
    const text = message.toLowerCase();

    const waiting = pending.get(sessionId);
    if (waiting) {
        pending.delete(sessionId);
        const name = message.replace(/^(my name is|it'?s|i'?m|i am|this is)\s+/i, '').trim().slice(0, 60);
        const booked = addAppointment(state, {
            client_name: name,
            client_phone: '+12025550199',
            service: waiting.service,
            datetime: waiting.start.toISOString(),
            notes: 'Booked from the Chat Test',
        });
        return say(`You're booked, ${name}: ${waiting.service}, ${show(waiting.start)}.`, ['bookAppointment'], booked.id);
    }

    const active = state.services.filter((s) => s.active);
    const when = parseWhen(message);
    if (when || /\b(book|appointment|slot|available|reserve)/.test(text)) {
        if (!when) return say('Sure. What day and time? For example: tomorrow at 2pm.');
        if (when < new Date()) return say('That time has passed. What other time works for you?', ['getCurrentDateTime']);
        const problem = slotProblem(state, when);
        const tools = ['getCurrentDateTime', 'checkAvailability'];
        if (problem) return say(`Sorry, ${problem}. What other time works for you?`, tools);
        const wanted = [...active].sort((a, b) => b.name.length - a.name.length).find((s) => text.includes(s.name.toLowerCase()));
        const choice = wanted?.name ?? active[0]?.name ?? 'Haircut';
        pending.set(sessionId, { start: when, service: choice });
        return say(`${show(when)} is free for a ${choice.toLowerCase()}. What name should I put it under?`, tools);
    }
    if (/service|offer|price|cost|how much|haircut|beard|shave/.test(text)) {
        return say(`We offer: ${active.map((s) => `${s.name} ($${s.price})`).join(', ')}.`, ['getAvailableServices']);
    }
    if (/where|address|located|location|direction/.test(text)) {
        return say(`We're at ${state.config.business_address}.`, ['getBusinessLocation']);
    }
    if (/open|close|hour/.test(text)) {
        const { monday, sunday } = state.config.business_hours;
        const line = (h: typeof monday) => (h.enabled ? `${h.start} to ${h.end}` : 'closed');
        return say(`Monday: ${line(monday)}. Sunday: ${line(sunday)}.`);
    }
    if (/^(hi|hello|hey)\b/.test(text)) return say(`Hi, this is ${SHOP_NAME}. Ask about services, hours, the address, or book a visit.`);
    return say('This demo chat follows a short script. Try services, prices, hours, the address, or "book tomorrow at 2pm".');
}
