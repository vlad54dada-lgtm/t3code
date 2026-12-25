import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { delegatedChildIsWorking } from "@t3tools/client-runtime/state/models";
import {
  formatSubagentDisplayTitle,
  subagentCardDetail,
} from "@t3tools/client-runtime/state/subagent-display";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { formatSelectedEffort } from "@t3tools/client-runtime/state/thread-execution";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts";
import { formatModelSlugName } from "@t3tools/shared/model";
import * as DateTime from "effect/DateTime";
import { part, plural, T, useGT, useMessages, Var } from "gt-react";
import { BotIcon } from "lucide-react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { tickLiveDuration } from "~/lib/tickTextContent";
import { useDescendantSubagentShells, useThreadShell } from "~/state/entities";
import { textDirection } from "~/textDirection";
import { formatRelativeTimeLabel } from "~/timestampFormat";
import type { SidebarThreadSummary } from "../../types";
import { CandleIcon } from "../CandleIcon";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { getTriggerDisplayModelName } from "../chat/providerIconUtils";
import { resolveWorkingStartedAt } from "../Sidebar.logic";
import type { SidebarProviderEntry } from "./SidebarThreadRow";

const LISTED_SUBAGENTS = 3;
const LISTED_MODELS = 4;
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

function finishedAt(child: OrchestrationV2ThreadShell): number {
  return DateTime.toEpochMillis(child.latestRunCompletedAt ?? child.settledAt ?? child.updatedAt);
}

/** The other models that worked in a thread as subagents, each with its latest work. */
export function SidebarThreadHelperModels(props: {
  thread: SidebarThreadSummary;
  providerEntryByInstanceId: ReadonlyMap<string, SidebarProviderEntry>;
}) {
  const { thread } = props;
  const m = useMessages();
  const nowMinute = useNowMinute();
  const children = useDescendantSubagentShells(scopeThreadRef(thread.environmentId, thread.id));
  const latestByModel = new Map<string, { child: OrchestrationV2ThreadShell; at: number }>();
  for (const child of children) {
    const model = child.modelSelection.model;
    if (model === thread.modelSelection.model) continue;
    const at = delegatedChildIsWorking(child) ? Number.POSITIVE_INFINITY : finishedAt(child);
    const known = latestByModel.get(model);
    if (known === undefined || at > known.at) latestByModel.set(model, { child, at });
  }
  return [...latestByModel]
    .toSorted(([, a], [, b]) => (a.at === b.at ? 0 : b.at - a.at))
    .slice(0, LISTED_MODELS)
    .map(([slug, { child, at }]) => {
      const entry = props.providerEntryByInstanceId.get(child.providerInstanceId);
      const model = entry?.models.find((candidate) => candidate.slug === slug);
      const name = model
        ? getTriggerDisplayModelName(model, entry?.driverKind)
        : formatModelSlugName(slug);
      const effort = formatSelectedEffort(
        child.modelSelection,
        model?.capabilities?.optionDescriptors,
      );
      return (
        <div key={slug} className="flex min-w-0 items-center gap-2">
          {entry ? (
            <ProviderInstanceIcon
              driverKind={entry.driverKind}
              displayName={entry.displayName}
              acpRegistryAgentId={entry.acpRegistryAgentId}
              acpRegistryIconUrl={entry.acpRegistryIconUrl}
              iconClassName="size-3 shrink-0 opacity-60"
            />
          ) : (
            <BotIcon aria-hidden className="size-3 shrink-0" />
          )}
          <span className="min-w-0 flex-1 truncate text-foreground/75">
            {effort === null ? name : `${name} ${effort}`}
          </span>
          {at === Number.POSITIVE_INFINITY ? (
            <span className="flex shrink-0 items-center gap-1 text-info-foreground">
              <CandleIcon aria-hidden className="size-3.5" />
              <T context="a model in the thread hover card">working</T>
            </span>
          ) : (
            <span className="shrink-0">
              <T context="a model in the thread hover card, with how long ago">
                finished{" "}
                <Var>
                  {formatRelativeTimeLabel(
                    new Date(at).toISOString(),
                    Date.parse(`${nowMinute}:00.000Z`),
                    m,
                  )}
                </Var>
              </T>
            </span>
          )}
        </div>
      );
    });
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
