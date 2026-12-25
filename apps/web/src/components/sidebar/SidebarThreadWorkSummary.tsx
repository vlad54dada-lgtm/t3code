import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { delegatedChildIsWorking } from "@t3tools/client-runtime/state/models";
import {
  formatSubagentDisplayTitle,
  subagentCardDetail,
} from "@t3tools/client-runtime/state/subagent-display";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import * as DateTime from "effect/DateTime";
import { part, plural, T, useGT, useMessages, Var } from "gt-react";
import { BotIcon } from "lucide-react";

import { tickLiveDuration } from "~/lib/tickTextContent";
import { useDescendantSubagentShells, useThreadShell } from "~/state/entities";
import { textDirection } from "~/textDirection";
import type { SidebarThreadSummary } from "../../types";
import { resolveWorkingStartedAt } from "../Sidebar.logic";

const LISTED_SUBAGENTS = 3;
const LAST_MESSAGE_CHARS = 400;

/** What a working thread is busy with: its subagents and how long they and the thread have run. */
export function SidebarThreadWorkSummary({ thread }: { thread: SidebarThreadSummary }) {
  const gt = useGT();
  const m = useMessages();
  const children = useDescendantSubagentShells(scopeThreadRef(thread.environmentId, thread.id));
  const status = resolveThreadListStatus(thread);
  if (status !== "working" && status !== "preparing" && status !== "waiting") return null;

  const startedAt = Date.parse(resolveWorkingStartedAt(thread) ?? "");
  const working = children.filter(delegatedChildIsWorking).map((child) => ({
    id: child.id as string,
    title: child.title,
    startedAt: child.activityRunStartedAt ?? child.latestRunStartedAt ?? null,
  }));
  // A provider's own subagents have no thread on some providers; their tasks still carry a name.
  const named =
    working.length > 0
      ? working
      : thread.pendingBackgroundTasks.flatMap((task) =>
          task.kind === "subagent" && task.description
            ? [{ id: task.taskId as string, title: task.description, startedAt: null }]
            : [],
        );
  const count = Math.max(thread.runningSubagentCount ?? 0, named.length);
  const listed = named.slice(0, LISTED_SUBAGENTS);
  const more = count - listed.length;

  return (
    <div className="flex min-w-56 flex-col gap-1.5 pl-0.5 text-xs text-muted-foreground">
      <div className="flex gap-6">
        {count > 0 ? (
          <div>
            <div className="text-xl leading-tight font-semibold text-foreground tabular-nums">
              {count}
            </div>
            {gt`${plural({ count }, { one: part`subagent working`, other: part`subagents working` })}`}
          </div>
        ) : null}
        {Number.isNaN(startedAt) ? null : (
          <div>
            <div
              ref={tickLiveDuration(startedAt, m)}
              className="text-xl leading-tight font-semibold text-foreground tabular-nums"
            />
            <T context="under how long a thread has been working">in progress</T>
          </div>
        )}
      </div>
      {listed.map((agent) => (
        <div key={agent.id} className="flex min-w-0 items-center gap-2">
          <BotIcon aria-hidden className="size-3 shrink-0" />
          <span
            className="min-w-0 flex-1 truncate text-foreground/75"
            dir={textDirection(agent.title)}
          >
            {formatSubagentDisplayTitle(agent.title)}
          </span>
          {agent.startedAt === null ? null : (
            <span
              ref={tickLiveDuration(DateTime.toEpochMillis(agent.startedAt), m)}
              className="shrink-0 tabular-nums"
            />
          )}
        </div>
      ))}
      {listed.length > 0 && more > 0 ? (
        <div className="pl-5">
          <T>
            and <Var>{more}</Var> more
          </T>
        </div>
      ) : null}
    </div>
  );
}

/** The end of the hover card: what the agent said last. */
export function SidebarThreadLastMessage({ thread }: { thread: SidebarThreadSummary }) {
  // The rows' own shell skips streamed text, and this card reads it only while open.
  const message = useThreadShell(scopeThreadRef(thread.environmentId, thread.id))?.source
    .latestVisibleMessage;
  const text =
    message?.role === "assistant"
      ? subagentCardDetail(message.text.slice(0, LAST_MESSAGE_CHARS))
      : null;
  return text ? (
    <p
      className="mt-0.5 line-clamp-3 border-t border-border/60 pt-2 wrap-anywhere"
      dir={textDirection(text)}
    >
      {text}
    </p>
  ) : null;
}
