# pi-handoff-at-limit

A [pi](https://pi.dev) extension: when the context window is nearly full, the agent stops what it is doing, writes `HANDOFF.md` for the next agent, and ends the run.

It's useful when compaction is off, or when you'd rather start a fresh agent from a written handoff than continue from a compacted summary.

## Install

```bash
pi install git:github.com/khromov/pi-handoff-at-limit
```

Or try it for one run without installing:

```bash
pi -e git:github.com/khromov/pi-handoff-at-limit
```

## How it works

1. After every turn in which the agent used tools, the extension checks `ctx.getContextUsage()`. Once usage reaches the threshold (80% by default), it adds a message to the conversation telling the agent to stop and write `HANDOFF.md`: the goal, what is done, what is in progress, key findings and dead ends, and the next steps.
2. From then on, every tool call is blocked except reading, writing or editing `HANDOFF.md`, so the agent can't keep working on the task.
3. After `HANDOFF.md` is written, every tool call is blocked with `terminate`, so the run ends after the agent's closing message. In print mode (`pi -p`) the process exits.

A turn in which the agent made no tool calls is its final answer, so the extension does nothing there. The trigger fires once per session.

To continue, start a new session and point it at the file, for example `pi "Read HANDOFF.md and continue the work"`.

## Settings

Set these environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PI_HANDOFF_AT` | `80` | Percent of the model's context window that triggers the handoff |
| `PI_HANDOFF_FILE` | `HANDOFF.md` | Name of the handoff file, written in the working directory |

Leave enough room for the handoff itself. On a 64K model, 80% leaves about 13K tokens. Usage is measured against the model's `contextWindow` in pi's model config, so that value needs to match the context the server actually serves.

## License

MIT
