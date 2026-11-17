// Sending envelopes. HttpTransport queues them and sends one at a time in the
// background, so a capture never waits on the network; how a request is made
// (Node's https, the browser's fetch) is the platform's Connection.
// ConsoleTransport prints them instead.

import { debug, describe, warnOnce, write } from "./debug";
import type { Envelope } from "./protocol";

export interface Transport {
  send(envelope: Envelope): void;
  /**
   * Resolves true once everything queued is sent, false after timeout ms.
   * exiting: the process is ending, so a failed envelope is not tried again.
   */
  flush(timeout: number, exiting?: boolean): Promise<boolean>;
  close(timeout: number): Promise<boolean>;
  /** The process ends right after this returns: sends what is pending now, then closes. */
  drain(timeout: number): void;
  /** The page may be closing: starts sending what is queued at once, and keeps going. */
  sendQueued(): void;
}

export interface Connection {
  /** Rejects on a network error or timeout. */
  post(body: string, headers: Record<string, string>): Promise<Response>;
  close(): void;
  /** Sends the bodies before returning (Node, waiting at most timeout ms), or starts sending them so they survive the page closing (browser). */
  sendNow?(bodies: string[], headers: Record<string, string>, timeout: number): void;
}

export interface Response {
  status: number;
  detail: string;
  retryAfter?: string | null;
}

const ATTEMPTS = 3;
const DEFAULT_PAUSE = 60_000;

export class HttpTransport implements Transport {
  private readonly queue: Envelope[] = [];
  private sending = false;
  private closed = false;
  private waiting: Array<() => void> = []; // flush calls, told when the queue is empty
  private pausedUntil = 0; // set by a 429 or 503 answer
  private exiting = false;
  private current: Envelope | undefined; // being sent
  private wake: (() => void) | undefined; // ends the wait before a retry

  constructor(
    private readonly connection: Connection,
    private readonly headers: Record<string, string>,
    private readonly maxQueueSize: number,
  ) {}

  send(envelope: Envelope): void {
    if (this.closed || this.paused()) return;
    if (this.queue.length >= this.maxQueueSize) {
      debug("the send queue is full, an envelope was dropped");
      return;
    }
    this.queue.push(envelope);
    if (!this.sending) {
      this.sending = true;
      queueMicrotask(() => void this.run()); // after the capture has returned
    }
  }

  flush(timeout: number, exiting = false): Promise<boolean> {
    if (!this.sending) return Promise.resolve(true);
    if (exiting) {
      this.exiting = true;
      this.wake?.();
    }
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve(true);
      };
      const timer = setTimeout(() => {
        this.waiting = this.waiting.filter((w) => w !== done);
        resolve(false);
      }, timeout);
      this.waiting.push(done);
    });
  }

  async close(timeout: number): Promise<boolean> {
    const sent = await this.flush(timeout);
    this.closed = true;
    this.queue.length = 0;
    this.connection.close();
    return sent;
  }

  private async run(): Promise<void> {
    try {
      for (let envelope = this.queue.shift(); envelope; envelope = this.queue.shift()) {
        this.current = envelope;
        await this.deliver(envelope);
      }
    } finally {
      this.current = undefined;
      this.sending = false;
      this.exiting = false;
      for (const done of this.waiting.splice(0)) done();
    }
  }

  // What is being sent is sent again: the server keeps one copy per event_id.
  drain(timeout: number): void {
    if (this.closed) return;
    const pending = this.current ? [this.current, ...this.queue] : [...this.queue];
    this.closed = true;
    this.queue.length = 0;
    this.sendNow(pending, timeout);
  }

  // What is being sent already goes out with keepalive in the browser.
  sendQueued(): void {
    if (!this.closed) this.sendNow(this.queue.splice(0), 0);
  }

  private sendNow(pending: Envelope[], timeout: number): void {
    if (!pending.length || Date.now() < this.pausedUntil || !this.connection.sendNow) return;
    const sentAt = new Date().toISOString();
    debug(`sending ${pending.length} envelope(s) at once`);
    const bodies = pending.map((envelope) => JSON.stringify({ ...envelope, sent_at: sentAt }));
    this.connection.sendNow(bodies, this.headers, timeout);
  }

  private paused(): boolean {
    if (Date.now() >= this.pausedUntil) return false;
    debug("the server asked to wait, an envelope was dropped");
    return true;
  }

  // Tried again after a network error or a 5xx, 1 s and then 2 s later; a 4xx
  // would fail the same way again. The waits never keep the process alive.
  // Once it is ending they would only delay the exit: a wait ends at once
  // with one last try, and there is no next one.
  private async deliver(envelope: Envelope): Promise<void> {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      if (attempt) {
        if (this.exiting) {
          debug("the process is ending, the envelope was dropped");
          return;
        }
        const wait = 2 ** (attempt - 1) * 1000 + Math.random() * 500;
        debug(`trying again in ${(wait / 1000).toFixed(1)} s`);
        await new Promise<void>((resolve) => {
          this.wake = resolve;
          (setTimeout(resolve, wait) as { unref?: () => void }).unref?.();
        });
        this.wake = undefined;
      }
      if (this.closed || this.paused()) return;
      const status = await this.post(envelope);
      if (status === 429 || status === 503) return;
      if (status !== undefined && status < 500) return;
    }
    debug(`the envelope was dropped after ${ATTEMPTS} attempts`);
  }

  /** The status, or undefined when the server could not be reached. */
  private async post(envelope: Envelope): Promise<number | undefined> {
    // Set now, not at capture: the server compares it with its own clock
    // to correct events from machines whose clock is wrong.
    envelope.sent_at = new Date().toISOString();
    let response: Response;
    try {
      response = await this.connection.post(JSON.stringify(envelope), this.headers);
    } catch (error) {
      debug(`could not reach the server: ${describe(error)}`);
      return undefined;
    }
    const { status, detail, retryAfter } = response;
    if (status === 429 || status === 503) {
      const seconds = Number(retryAfter);
      const pause = seconds > 0 ? seconds * 1000 : DEFAULT_PAUSE;
      this.pausedUntil = Date.now() + pause;
      debug(`the server answered ${status}, pausing for ${pause / 1000} s`);
    } else if (status === 401) warnOnce("the server rejected the DSN's public key (401), check the DSN");
    else if (status >= 300) debug(`the server answered ${status}: ${detail.slice(0, 500)}`);
    else debug(`sent, the server answered ${status}`);
    return status;
  }
}

/** transport: "console" prints each envelope to stderr, for development. */
export class ConsoleTransport implements Transport {
  send(envelope: Envelope): void {
    envelope.sent_at = new Date().toISOString();
    write(JSON.stringify(envelope, null, 2));
  }

  async flush(): Promise<boolean> {
    return true;
  }

  async close(): Promise<boolean> {
    return true;
  }

  drain(): void {}

  sendQueued(): void {}
}
