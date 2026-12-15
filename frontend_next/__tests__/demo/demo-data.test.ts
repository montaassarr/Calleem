/** Demo build: the sample data and the scripted logic behind the mock API. */
import { describe, it, expect } from 'vitest'
import { addAppointment, createState, overview, slotProblem, updateAppointment, wallet, walletHistory } from '@/lib/demo/data'
import { chatReply, parseWhen } from '@/lib/demo/chat'

const days = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 14 + i, 13, 0))

describe('sample data', () => {
    it.each(days)('never double-books a chair and always fills today (%s)', (now) => {
        const { appointments } = createState(now)
        const sorted = appointments
            .filter((a) => a.status !== 'cancelled')
            .sort((a, b) => a.datetime.localeCompare(b.datetime))
        for (let i = 1; i < sorted.length; i += 1) {
            expect(Date.parse(sorted[i].start_time)).toBeGreaterThanOrEqual(Date.parse(sorted[i - 1].end_time))
        }
        expect(sorted.some((a) => new Date(a.datetime).toDateString() === now.toDateString())).toBe(true)
    })

    it('only uses phone numbers reserved for fiction', () => {
        const numbers = JSON.stringify(createState()).match(/\+\d{6,}/g) ?? []
        expect(numbers.length).toBeGreaterThan(0)
        for (const n of numbers) expect(n).toMatch(/^\+120255501\d\d$/)
    })

    it('has the booking that each booking call talks about', () => {
        const now = days[0]
        const state = createState(now)
        const booked = state.appointments.filter((a) => a.source === 'phone_call')
        expect(booked).toHaveLength(3)
        for (const apt of booked) {
            const call = state.calls.find((c) => c.clientPhoneNumber === apt.client_phone)
            const day = new Date(apt.datetime).toLocaleDateString('en-US', { weekday: 'long' })
            expect(call?.messages.some((m) => m.text.includes(`${day} at 12 PM`))).toBe(true)
        }
    })

    it('keeps totals consistent with the calls and bookings', () => {
        const now = days[2]
        const state = createState(now)
        const left = walletHistory(state, now).reduce((sum, e) => sum + e.minutes, 0)
        expect(wallet(state, now).minutes_balance).toBeCloseTo(left)
        const before = overview(state, now).revenue.this_month
        addAppointment(state, { client_name: 'A', client_phone: '1', service: 'Haircut', datetime: now.toISOString() })
        expect(overview(state, now).revenue.this_month).toBe(before + 25)
    })
})

describe('bookings', () => {
    it('creates, then frees the slot when cancelled', () => {
        const state = createState(days[0])
        const start = new Date(2026, 11, 15, 17, 30)
        expect(slotProblem(state, start)).toBeNull()
        const { id } = addAppointment(state, { client_name: 'A', client_phone: '1', service: 'Haircut', datetime: start.toISOString() })
        expect(slotProblem(state, start)).toContain('already booked')
        expect(updateAppointment(state, id, { status: 'cancelled' })?.status).toBe('cancelled')
        expect(slotProblem(state, start)).toBeNull()
    })

    it('refuses times outside opening hours', () => {
        expect(slotProblem(createState(days[0]), new Date(2026, 11, 15, 20, 0))).toContain('open')
    })
})

describe('scripted chat', () => {
    const now = days[0] // a Monday

    it('reads a day and a time', () => {
        expect(parseWhen('Can I book for tomorrow at 2pm?', now)).toEqual(new Date(2026, 11, 15, 14, 0))
        expect(parseWhen('friday 14:30', now)).toEqual(new Date(2026, 11, 18, 14, 30))
        expect(parseWhen('monday at noon', now)).toEqual(new Date(2026, 11, 21, 12, 0))
        expect(parseWhen('tomorrow', now)).toBeNull()
    })

    it('books after asking for a name', () => {
        const state = createState()
        const count = state.appointments.length
        expect(chatReply(state, 's', 'book a beard trim tomorrow at 2pm').response).toMatch(/beard trim.*name/)
        const reply = chatReply(state, 's', "I'm Jo")
        expect(state.appointments).toHaveLength(count + 1)
        expect(state.appointments.find((a) => a.id === reply.appointment_id)).toMatchObject({ client_name: 'Jo', service: 'Beard trim' })
    })
})
