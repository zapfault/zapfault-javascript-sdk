// error.stack is text; this turns it into frames, oldest call first. Node,
// Chrome and Edge write it the V8 way:
//     at chargeCard (/app/pay.js:10:5)
//     at async handler (file:///app/server.mjs:3:9)
//     at /app/index.js:1:1
// Firefox and Safari write "function@file:line:column", the function empty
// when it has no name:
//     chargeCard@https://shop.example/app.js:10:5
//     @https://shop.example/app.js:1:1

export interface StackLine {
  function?: string;
  file: string;
  line?: number;
  column?: number;
}

// "Timeout.handler [as _onTimeout]": the alias is how it was called, not its name.
const ALIAS = / \[as [^\]]*\]$/;
const V8 = /^\s*at (?:(.+?) \((.*?)(?::(\d+):(\d+))?\)|(.*?):(\d+):(\d+))$/;
const GECKO = /^\s*(?:async\*)?(.*?)@(.*?):(\d+):(\d+)\s*$/; // Firefox marks an await "async*"

export function parseStack(stack: string): StackLine[] {
  const lines: StackLine[] = [];
  for (const text of stack.split("\n")) {
    const m = V8.exec(text);
    if (m) {
      lines.push(
        m[2] !== undefined
          ? { function: m[1]?.replace(ALIAS, ""), file: m[2], line: number(m[3]), column: number(m[4]) }
          : { file: m[5] ?? "", line: number(m[6]), column: number(m[7]) },
      );
      continue;
    }
    const g = GECKO.exec(text);
    if (g)
      lines.push({ function: g[1] || undefined, file: g[2] ?? "", line: number(g[3]), column: number(g[4]) });
  }
  return lines.reverse();
}

function number(text: string | undefined): number | undefined {
  return text === undefined ? undefined : Number(text);
}
