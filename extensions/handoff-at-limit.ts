/**
 * handoff-at-limit: when the context window gets nearly full, tell the agent to
 * write HANDOFF.md for the next agent, then make it stop.
 *
 *   PI_HANDOFF_AT   percent of the context window that triggers it (default 95)
 *   PI_HANDOFF_FILE file name to write (default HANDOFF.md, in the cwd)
 *
 * Phases:
 *   normal  -> after any turn that used tools and left usage >= PI_HANDOFF_AT,
 *              inject a user-role message asking for the handoff.
 *   handoff -> every tool call is blocked except reading/writing/editing the
 *              handoff file, so the agent can't keep working.
 *   done    -> once the file is written, every tool call is blocked with
 *              terminate, so the run ends after its closing message.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const WARN_AT = Number(process.env.PI_HANDOFF_AT ?? 95);
const FILE = process.env.PI_HANDOFF_FILE ?? "HANDOFF.md";

const isHandoffPath = (p: unknown) => typeof p === "string" && p.split(/[\\/]/).pop() === FILE;

const warning = (pct: number) => `[context limit] Your context window is ${pct.toFixed(0)}% full. Stop the task now.

Write ${FILE} in the working directory (overwrite it with the write tool) so a fresh agent with no memory of this session can pick up where you left off. Include:
- The goal, as you understood it
- What is done, with file paths and how you verified it
- What is in progress, and its exact state (half-made edits, failing tests, commands mid-run)
- Key findings, decisions and dead ends, so the next agent doesn't repeat them
- The next concrete steps, in order

Do not do any more work: other tools are now disabled. After writing ${FILE}, reply with one line saying it is written, and stop.`;

export default function (pi: ExtensionAPI) {
	let phase: "normal" | "handoff" | "done" = "normal";
	const handoffWrites = new Set<string>();

	pi.on("session_start", () => {
		phase = "normal";
		handoffWrites.clear();
	});

	pi.on("turn_end", (event, ctx) => {
		if (phase !== "normal" || event.outcome !== "completed") return;
		// No tool results means the agent gave its final answer: nothing to hand off.
		if (event.toolResults.length === 0) return;
		const pct = ctx.getContextUsage()?.percent;
		if (pct == null || pct < WARN_AT) return;

		phase = "handoff";
		if (ctx.hasUI) ctx.ui.notify(`Context ${pct.toFixed(0)}% full: asking for ${FILE}`, "warning");
		return {
			entries: [
				...event.entries,
				{ type: "custom_message", customType: "handoff-at-limit", content: warning(pct), display: true },
			],
			continue: true,
		};
	});

	pi.on("tool_call", (event) => {
		if (phase === "normal") return;
		const input = event.input as { path?: unknown };
		const touchesHandoff = ["read", "write", "edit"].includes(event.toolName) && isHandoffPath(input.path);

		if (phase === "handoff" && touchesHandoff) {
			if (event.toolName !== "read") handoffWrites.add(event.toolCallId);
			return;
		}
		if (phase === "handoff") {
			return { block: true, reason: `Context nearly full: only ${FILE} may be written now. Write it, then stop.` };
		}
		return { block: true, reason: `${FILE} is written. Stop now.`, terminate: true };
	});

	pi.on("tool_execution_end", (event) => {
		if (phase === "handoff" && handoffWrites.has(event.toolCallId) && !event.isError) phase = "done";
	});
}
