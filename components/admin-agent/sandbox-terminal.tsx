"use client";

import {
  Terminal,
  TerminalActions,
  TerminalContent,
  TerminalCopyButton,
  TerminalHeader,
  TerminalTitle,
} from "@/components/ai-elements/terminal";
import { Shimmer } from "@/components/ai-elements/shimmer";
import type { AdminToolPart } from "./tool-parts";

export function SandboxTerminal({ part }: { part: AdminToolPart<"bash"> }) {
  const command = part.input?.command ?? "";
  const running = part.state === "input-streaming" || part.state === "input-available";

  let output = `$ ${command}\n`;
  let status: React.ReactNode = null;
  let failed = false;
  if (part.state === "output-available") {
    const { stdout, stderr, exitCode } = part.output;
    output += [stdout, stderr].filter(Boolean).join("\n");
    failed = exitCode !== 0;
    status = failed ? `Exited with code ${exitCode}` : "Done";
  } else if (part.state === "output-error") {
    failed = true;
    status = "Sandbox unavailable";
    output += "The sandbox could not run this command.";
  } else if (running) {
    status = <Shimmer as="span">Running</Shimmer>;
  }

  return (
    <Terminal output={output} isStreaming={running} aria-label="Sandbox command" className="w-full">
      <TerminalHeader>
        <TerminalTitle className="min-w-0">
          <span className="truncate">
            Sandbox{command && <code className="ml-2 font-mono text-zinc-300">{command.split("\n")[0]}</code>}
          </span>
        </TerminalTitle>
        <div className="flex shrink-0 items-center gap-2">
          <span role="status" className={failed ? "text-xs text-red-400" : "text-xs text-zinc-400"}>
            {status}
          </span>
          <TerminalActions>
            <TerminalCopyButton aria-label="Copy command and output" />
          </TerminalActions>
        </div>
      </TerminalHeader>
      <TerminalContent className="max-h-72 text-xs" />
    </Terminal>
  );
}
