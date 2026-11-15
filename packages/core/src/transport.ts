// Sending envelopes. HttpTransport queues them and sends one at a time in the
// background, so a capture never waits on the network; how a request is made
// (Node's https, the browser's fetch) is the platform's Connection.
// ConsoleTransport prints them instead.

import { debug, describe, warnOnce } from "./debug";

export type Envelope = Record<string, unknown>;

export interface Transport {
  send(envelope: Envelope): void;
  /** Resolves true once everything queued is sent, false after timeout ms. */
  flush(timeout: number): Promise<boolean>;
  close(timeout: number): Promise<boolean>;
}

export interface Connection {
  post(body: string, headers: Record<string, string>): Promise<{ status: number; detail: string }>;
  close(): void;
}

export class HttpTransport implements Transport {
  private readonly queue: Envelope[] = [];
  private sending = false;
  private closed = false;
  private waiting: Array<() => void> = []; // flush calls, told when the queue is empty

  constructor(
    private readonly connection: Connection,
    private readonly headers: Record<string, string>,
    private readonly maxQueueSize: number,
  ) {}

  send(envelope: Envelope): void {
    if (this.closed) return;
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

  flush(timeout: number): Promise<boolean> {
    if (!this.sending) return Promise.resolve(true);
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
        await this.deliver(envelope);
      }
    } finally {
      this.sending = false;
      for (const done of this.waiting.splice(0)) done();
    }
  }

  private async deliver(envelope: Envelope): Promise<void> {
    // Set now, not at capture: the server compares it with its own clock
    // to correct events from machines whose clock is wrong.
    envelope.sent_at = new Date().toISOString();
    try {
      const { status, detail } = await this.connection.post(JSON.stringify(envelope), this.headers);
      if (status === 401) warnOnce("the server rejected the DSN's public key (401), check the DSN");
      else if (status >= 300) debug(`the server answered ${status}: ${detail.slice(0, 500)}`);
      else debug(`sent, the server answered ${status}`);
    } catch (error) {
      debug(`could not reach the server: ${describe(error)}`);
    }
  }
}

/** transport: "console" prints each envelope to stderr, for development. */
export class ConsoleTransport implements Transport {
  send(envelope: Envelope): void {
    envelope.sent_at = new Date().toISOString();
    console.error(JSON.stringify(envelope, null, 2));
  }

  async flush(): Promise<boolean> {
    return true;
  }

  async close(): Promise<boolean> {
    return true;
  }
}
