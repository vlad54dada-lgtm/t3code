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

const LISTED_SUBAGENTS = 4;

const ROLE_LABELS = {
  lead: msg({ context: "role of an agent: runs the project and hands out work" })`Lead`,
  maker: msg({ context: "role of an agent: does the work of this thread" })`Maker`,
  reviewer: msg({ context: "role of an agent: checks the maker's work" })`Reviewer`,
  second: msg({ context: "role of an agent: makes another version of the work" })`Second version`,
  helper: msg({ context: "role of an agent: helps the maker" })`Helper`,
};
type Role = keyof typeof ROLE_LABELS;

// A subagent has no role of its own, so the first words of its title name it.
const SUBAGENT_ROLES: ReadonlyArray<readonly [Role, RegExp]> = [
  ["maker", /^(?:мастер|maker|master)(?!\p{L})/iu],
  ["reviewer", /^(?:провер|ревью|review|check|verif)/iu],
  ["second", /^(?:втор(?:ой|ая) (?:вариант|версия)|second (?:version|variant))/iu],
];
const ROLE_ORDER: ReadonlyArray<Role> = ["maker", "reviewer", "second", "helper"];

function subagentRole(child: OrchestrationV2ThreadShell): Role {
  return SUBAGENT_ROLES.find(([, title]) => title.test(child.title.trim()))?.[0] ?? "helper";
}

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
  role: Role;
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

/** Who works in a thread: the project's lead, the thread's own model, and its subagents by role. */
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
  const leads = isLead
    ? []
    : threads.filter(
        (candidate) =>
          candidate.environmentId === thread.environmentId &&
          candidate.projectId === thread.projectId &&
          isLeadThreadTitle(candidate.title),
      );
  const lead = leads.find((candidate) => candidate.pinnedAt !== null) ?? leads[0];

  const ownModel = thread.modelSelection.model;
  const latest = new Map<string, { role: Role; child: OrchestrationV2ThreadShell; at: number }>();
  for (const child of children) {
    const role = subagentRole(child);
    const { model } = child.modelSelection;
    // The thread's own row already stands for its model making and helping.
    if (model === ownModel && (role === "maker" || role === "helper")) continue;
    const at = delegatedChildIsWorking(child) ? Number.POSITIVE_INFINITY : finishedAt(child);
    const key = `${role} ${model}`;
    const known = latest.get(key);
    if (known === undefined || at > known.at) latest.set(key, { role, child, at });
  }
  const crew = [...latest.values()]
    .toSorted(
      (a, b) =>
        ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) ||
        (a.at === b.at ? 0 : b.at - a.at),
    )
    .slice(0, LISTED_SUBAGENTS);

  return (
    <div className="flex min-w-60 flex-col gap-2 border-t border-border/60 pt-2 pb-0.5 pl-0.5 text-xs text-muted-foreground">
      {lead ? (
        <CrewRow
          role="lead"
          instanceId={lead.runtime?.providerInstanceId ?? lead.modelSelection.instanceId}
          selection={lead.modelSelection}
          providerEntryByInstanceId={providerEntryByInstanceId}
        />
      ) : null}
      <CrewRow
        role={isLead ? "lead" : "maker"}
        instanceId={thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId}
        selection={thread.modelSelection}
        providerEntryByInstanceId={providerEntryByInstanceId}
      />
      {crew.map(({ role, child, at }) => (
        <CrewRow
          key={child.id}
          role={role}
          instanceId={child.providerInstanceId}
          selection={child.modelSelection}
          providerEntryByInstanceId={providerEntryByInstanceId}
          effortKnown={!isProviderNativeSubagentThread(child)}
        >
          {at === Number.POSITIVE_INFINITY ? (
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
                    new Date(at).toISOString(),
                    Date.parse(`${nowMinute}:00.000Z`),
                    m,
                  )}
                </Var>
              </T>
            </span>
          )}
        </CrewRow>
      ))}
      {lead && !crew.some(({ role }) => role === "reviewer") ? (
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
