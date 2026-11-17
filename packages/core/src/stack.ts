// error.stack is text; this turns it into frames, oldest call first. Node and
// Chrome write it the V8 way:
//     at chargeCard (/app/pay.js:10:5)
//     at async handler (file:///app/server.mjs:3:9)
//     at /app/index.js:1:1

export interface StackLine {
  function?: string;
  file: string;
  line?: number;
  column?: number;
}

// "Timeout.handler [as _onTimeout]": the alias is how it was called, not its name.
const ALIAS = / \[as [^\]]*\]$/;
const V8 = /^\s*at (?:(.+?) \((.*?)(?::(\d+):(\d+))?\)|(.*?):(\d+):(\d+))$/;

export function parseStack(stack: string): StackLine[] {
  const lines: StackLine[] = [];
  for (const text of stack.split("\n")) {
    const m = V8.exec(text);
    if (!m) continue;
    lines.push(
      m[2] !== undefined
        ? { function: m[1]?.replace(ALIAS, ""), file: m[2], line: number(m[3]), column: number(m[4]) }
        : { file: m[5] ?? "", line: number(m[6]), column: number(m[7]) },
    );
  }
  return lines.reverse();
}

function number(text: string | undefined): number | undefined {
  return text === undefined ? undefined : Number(text);
}
