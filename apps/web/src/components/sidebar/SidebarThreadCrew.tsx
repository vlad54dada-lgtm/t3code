import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { delegatedChildIsWorking } from "@t3tools/client-runtime/state/models";
import {
  formatSelectedEffort,
  REASONING_EFFORT_OPTION_IDS,
} from "@t3tools/client-runtime/state/thread-execution";
import {
  isProviderNativeSubagentThread,
  type ModelSelection,
  type OrchestrationV2ThreadShell,
  type ProviderInstanceId,
  type ProviderOptionDescriptor,
} from "@t3tools/contracts";
import { formatModelSlugName, getModelSelectionStringOptionValue } from "@t3tools/shared/model";
import * as DateTime from "effect/DateTime";
import { msg, T, useMessages, Var } from "gt-react";
import { BotIcon, SearchCheckIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { shouldShowInstanceBadge } from "~/providerInstances";
import { useDescendantSubagentShells, useQuietThreadShells } from "~/state/entities";
import { isLeadThreadTitle } from "~/threadTitleIcon";
import { formatRelativeTimeLabel } from "~/timestampFormat";
import type { SidebarThreadSummary } from "../../types";
import { CandleIcon } from "../CandleIcon";
import { EffortGlyph, resolveEffortGlyph } from "../chat/EffortGlyph";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { getTriggerDisplayModelName } from "../chat/providerIconUtils";
import type { SidebarProviderEntry } from "./SidebarThreadRow";

const ROLE_LABELS = {
  lead: msg({ context: "role of an agent: runs the project and hands out work" })`Lead`,
  maker: msg({ context: "role of an agent: does the work of this thread" })`Maker`,
  reviewer: msg({ context: "role of an agent: checks the maker's work" })`Reviewer`,
};

// A subagent has no role of its own, so the first word of its title names a reviewer.
const REVIEWER_TITLE = /^\s*(?:провер|ревью|review|check|verif)/iu;

function finishedAt(child: OrchestrationV2ThreadShell): number {
  return DateTime.toEpochMillis(child.latestRunCompletedAt ?? child.settledAt ?? child.updatedAt);
}

/** How hard the model was told to think: bars out of its own levels, and the level's name. */
function Effort(props: {
  selection: ModelSelection;
  descriptors: ReadonlyArray<ProviderOptionDescriptor> | undefined;
}) {
  const label = formatSelectedEffort(props.selection, props.descriptors);
  if (label === null) return null;
  const levels = props.descriptors?.find(
    (option) => option.role === "reasoning" || REASONING_EFFORT_OPTION_IDS.includes(option.id),
  );
  const glyph =
    levels?.type === "select"
      ? resolveEffortGlyph(
          levels,
          getModelSelectionStringOptionValue(props.selection, levels.id) ?? null,
        )
      : null;
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-foreground/75">
      {glyph ? (
        // Max sits above the ordinary levels, so it gets a bar of its own.
        <EffortGlyph
          count={glyph.count + 1}
          filled={glyph.special ? glyph.count + 1 : glyph.filled}
          size="xs"
        />
      ) : null}
      {label}
    </span>
  );
}

function CrewRow(props: {
  role: keyof typeof ROLE_LABELS;
  instanceId: ProviderInstanceId;
  selection: ModelSelection;
  providerEntryByInstanceId: ReadonlyMap<string, SidebarProviderEntry>;
  /** False for a provider's own subagents: their saved options are the parent's. */
  effortKnown?: boolean;
  children?: ReactNode;
}) {
  const m = useMessages();
  const { instanceId, selection } = props;
  const entry = props.providerEntryByInstanceId.get(instanceId);
  const model = entry?.models.find((candidate) => candidate.slug === selection.model);
  const name = model
    ? getTriggerDisplayModelName(model, entry?.driverKind)
    : formatModelSlugName(selection.model);
  const account =
    entry && shouldShowInstanceBadge(entry, props.providerEntryByInstanceId.values())
      ? ` · ${entry.displayName}`
      : "";
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {entry ? (
        <ProviderInstanceIcon
          driverKind={entry.driverKind}
          displayName={entry.displayName}
          acpRegistryAgentId={entry.acpRegistryAgentId}
          acpRegistryIconUrl={entry.acpRegistryIconUrl}
          iconClassName="size-4.5 text-foreground"
        />
      ) : (
        <BotIcon aria-hidden className="size-4.5 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {m(ROLE_LABELS[props.role])}
          {props.children}
        </div>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <span className="min-w-0 truncate font-medium text-foreground">
            {name}
            {account}
          </span>
          {props.effortKnown === false ? null : (
            <Effort selection={selection} descriptors={model?.capabilities?.optionDescriptors} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Who works on a thread: the project's lead, the thread's own model, and its latest reviewer. */
export function SidebarThreadCrew(props: {
  thread: SidebarThreadSummary;
  providerEntryByInstanceId: ReadonlyMap<string, SidebarProviderEntry>;
}) {
  const { thread, providerEntryByInstanceId } = props;
  const m = useMessages();
  const nowMinute = useNowMinute();
  const children = useDescendantSubagentShells(scopeThreadRef(thread.environmentId, thread.id));
  const threads = useQuietThreadShells();

  const isLead = isLeadThreadTitle(thread.title);
  const leads = threads.filter(
    (candidate) =>
      candidate.environmentId === thread.environmentId &&
      candidate.projectId === thread.projectId &&
      isLeadThreadTitle(candidate.title),
  );
  const lead = isLead
    ? thread
    : (leads.find((candidate) => candidate.pinnedAt !== null) ?? leads[0]);

  const reviewer = children
    .filter((child) => REVIEWER_TITLE.test(child.title))
    .map((child) => ({
      child,
      at: delegatedChildIsWorking(child) ? Number.POSITIVE_INFINITY : finishedAt(child),
    }))
    .reduce<{ child: OrchestrationV2ThreadShell; at: number } | null>(
      (latest, candidate) => (latest === null || candidate.at > latest.at ? candidate : latest),
      null,
    );

  return (
    <div className="flex min-w-60 flex-col gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
      {lead ? (
        <CrewRow
          role="lead"
          instanceId={lead.runtime?.providerInstanceId ?? lead.modelSelection.instanceId}
          selection={lead.modelSelection}
          providerEntryByInstanceId={providerEntryByInstanceId}
        />
      ) : null}
      {isLead ? null : (
        <CrewRow
          role="maker"
          instanceId={thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId}
          selection={thread.modelSelection}
          providerEntryByInstanceId={providerEntryByInstanceId}
        />
      )}
      {isLead ? null : reviewer ? (
        <CrewRow
          role="reviewer"
          instanceId={reviewer.child.providerInstanceId}
          selection={reviewer.child.modelSelection}
          providerEntryByInstanceId={providerEntryByInstanceId}
          effortKnown={!isProviderNativeSubagentThread(reviewer.child)}
        >
          {reviewer.at === Number.POSITIVE_INFINITY ? (
            <span className="flex items-center gap-0.5 text-info-foreground">
              <CandleIcon aria-hidden className="size-3.5" />
              <T context="a model in the thread hover card">working</T>
            </span>
          ) : (
            <span className="min-w-0 truncate opacity-75">
              ·{" "}
              <T context="a model in the thread hover card, with how long ago">
                finished{" "}
                <Var>
                  {formatRelativeTimeLabel(
                    new Date(reviewer.at).toISOString(),
                    Date.parse(`${nowMinute}:00.000Z`),
                    m,
                  )}
                </Var>
              </T>
            </span>
          )}
        </CrewRow>
      ) : lead ? (
        <div className="flex items-center gap-2.5">
          <SearchCheckIcon aria-hidden className="size-4.5 shrink-0" />
          <div>
            {m(ROLE_LABELS.reviewer)}
            <div className="font-medium">
              <T context="under Reviewer: no agent has checked this thread's work">
                not called yet
              </T>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
