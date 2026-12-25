import type { ScopedThreadRef } from "@t3tools/contracts";
import { fileBasename } from "@t3tools/shared/path";
import { useGT } from "gt-react";
import { useState } from "react";

import { useDiffPanelStore } from "~/diffPanelStore";
import { useTheme } from "~/hooks/useTheme";
import { useRightPanelStore } from "~/rightPanelStore";
import { InlineButton } from "../ui/button";
import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { DiffStatLabel } from "./DiffStatLabel";
import { PierreEntryIcon } from "./PierreEntryIcon";
import type { ThreadWorkFile, ThreadWorkFiles } from "./threadWorkFiles.logic";

const COLLAPSED_FILE_COUNT = 40;

/** What the thread's turns produced: results open as files, changes open in the diff. */
export function ThreadWorkFileSections(props: {
  readonly threadRef: ScopedThreadRef;
  readonly work: ThreadWorkFiles;
}) {
  const gt = useGT();
  const { threadRef, work } = props;
  return (
    <>
      <FileSection
        title={gt({ context: "files an agent made: pictures, sound, documents" })`Results`}
        files={work.results}
        partial={work.partial}
        onOpen={(file) => useRightPanelStore.getState().openFile(threadRef, file.path)}
      />
      <FileSection
        title={gt({ context: "files an agent changed" })`Changes`}
        files={work.changes}
        partial={work.partial}
        showStats
        onOpen={(file) => {
          useDiffPanelStore.getState().selectTurn(threadRef, file.runId, file.path);
          useRightPanelStore.getState().open(threadRef, "diff");
        }}
      />
    </>
  );
}

function FileSection(props: {
  readonly title: string;
  readonly files: ReadonlyArray<ThreadWorkFile>;
  readonly partial: boolean;
  readonly showStats?: boolean;
  readonly onOpen: (file: ThreadWorkFile) => void;
}) {
  const gt = useGT();
  const { resolvedTheme } = useTheme();
  const [expanded, setExpanded] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const { files } = props;
  if (files.length === 0) return null;
  const shown = showAll ? files : files.slice(0, COLLAPSED_FILE_COUNT);
  return (
    <section className="mt-2">
      <CollapsibleSectionHeader
        variant="panel"
        expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        accessory={
          <span className="shrink-0 tabular-nums">
            {files.length}
            {props.partial ? "+" : null}
          </span>
        }
      >
        {props.title}
      </CollapsibleSectionHeader>
      {expanded ? (
        <ul aria-label={props.title} className="m-0 flex list-none flex-col p-0">
          {shown.map((file) => {
            const name = fileBasename(file.path);
            const folder = file.path.slice(0, -name.length).replace(/\/$/, "");
            return (
              <li key={file.path} className="list-none">
                <SharedTooltipTrigger
                  label={file.path}
                  render={
                    <button
                      type="button"
                      onClick={() => props.onOpen(file)}
                      className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
                    />
                  }
                >
                  <PierreEntryIcon pathValue={file.path} kind="file" theme={resolvedTheme} />
                  <span className="max-w-[65%] shrink-0 truncate">{name}</span>
                  <span className="min-w-0 flex-1 truncate text-2xs text-muted-foreground">
                    {folder}
                  </span>
                  {props.showStats ? (
                    <DiffStatLabel
                      layout="inline"
                      additions={file.additions}
                      deletions={file.deletions}
                      className="shrink-0 text-2xs"
                    />
                  ) : null}
                </SharedTooltipTrigger>
              </li>
            );
          })}
          {shown.length < files.length ? (
            <li className="list-none px-2 py-1 text-xs">
              <InlineButton tone="muted" onClick={() => setShowAll(true)}>
                {gt`Show all ${{ count: files.length }}`}
              </InlineButton>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  );
}
