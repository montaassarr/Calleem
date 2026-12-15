import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

let starting: Promise<unknown> | undefined;

/** Starts the mock API once per page load (starting the worker twice throws). */
export function startDemoApi(): Promise<unknown> {
    starting ??= setupWorker(...handlers).start({ quiet: true, onUnhandledFrame: 'bypass' });
    return starting;
}
