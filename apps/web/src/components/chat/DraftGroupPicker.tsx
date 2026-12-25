import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ProjectIconColor, ThreadGroup } from "@t3tools/contracts";
import { msg, useGT, useMessages } from "gt-react";

import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { useEnvironments } from "~/state/environments";
import { environmentThreadShells } from "~/state/threads";
import { textDirection } from "~/textDirection";
import { ThreadGroupIcon } from "../ProjectFavicon";
import { Toggle } from "../ui/toggle";

// Fixed ids, so the same chip always sends to the same group.
const PRESET_GROUPS: ReadonlyArray<{
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly color: ProjectIconColor;
}> = [
  { id: "preset-story", name: msg("Story"), icon: "book-open", color: "amber" },
  { id: "preset-art", name: msg("Art"), icon: "palette", color: "rose" },
  { id: "preset-code", name: msg("Code"), icon: "braces", color: "sky" },
  { id: "preset-levels", name: msg("Levels"), icon: "map", color: "emerald" },
  { id: "preset-sound", name: msg("Sound"), icon: "music", color: "violet" },
  { id: "preset-testing", name: msg("Testing"), icon: "bug", color: "orange" },
];

/** Chips under a new thread's composer that choose the thread group it starts in. */
export function DraftGroupPicker({ draftId }: { readonly draftId: DraftId }) {
  const gt = useGT();
  const m = useMessages();
  const listed = useAtomValue(environmentThreadShells.listedThreadGroupsAtom);
  const { environments } = useEnvironments();
  const environmentId = useComposerDraftStore(
    (store) => store.getDraftSession(draftId)?.environmentId ?? null,
  );
  const selected = useComposerDraftStore((store) => store.getDraftSession(draftId)?.group ?? null);
  const enabled =
    environments.find((entry) => entry.environmentId === environmentId)?.serverConfig?.settings
      .threadGroupsEnabled === true;
  if (!enabled) return null;

  const presets = PRESET_GROUPS.map(
    (preset): ThreadGroup =>
      listed.find((group) => group.id === preset.id) ?? {
        id: preset.id,
        name: m(preset.name),
        icon: { kind: "lucide", name: preset.icon, color: preset.color },
      },
  );
  const presetIds = new Set(presets.map((group) => group.id));
  const groups = [...presets, ...listed.filter((group) => !presetIds.has(group.id))];

  const choose = (group: ThreadGroup | null) => {
    const store = useComposerDraftStore.getState();
    const session = store.getDraftSession(draftId);
    if (session === null) return;
    store.setLogicalProjectDraftThreadId(
      session.logicalProjectKey,
      scopeProjectRef(session.environmentId, session.projectId),
      draftId,
      { group },
    );
  };

  return (
    <div
      role="group"
      aria-label={gt`Thread group`}
      className="absolute inset-x-0 top-full flex max-h-24 flex-wrap justify-center gap-1 overflow-y-auto scrollbar-gutter-both pt-3 [@media(max-height:34rem)]:hidden"
    >
      {groups.map((group) => (
        <Toggle
          key={group.id}
          size="compact"
          variant="pill"
          pressed={selected?.id === group.id}
          onPressedChange={(pressed) => choose(pressed ? group : null)}
        >
          <ThreadGroupIcon icon={group.icon} className="size-3.5" />
          <span className="max-w-40 truncate" dir={textDirection(group.name)}>
            {group.name}
          </span>
        </Toggle>
      ))}
    </div>
  );
}
