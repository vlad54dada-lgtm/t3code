import type { ThreadCheckpointSummary } from "@t3tools/client-runtime/state/thread-checkpoints";
import { repositoryFilePath } from "@t3tools/client-runtime/state/thread-repositories";
import type { RunId } from "@t3tools/contracts";

export interface ThreadWorkFile {
  /** From the thread's folder, `/`-separated. */
  readonly path: string;
  readonly additions: number;
  readonly deletions: number;
  /** The last turn that changed the file. */
  readonly runId: RunId;
}

export interface ThreadWorkFiles {
  /** Files a person opens to look at or listen to: pictures, sound, video, models, documents. */
  readonly results: ReadonlyArray<ThreadWorkFile>;
  readonly changes: ReadonlyArray<ThreadWorkFile>;
  /** Some turn sent only part of its file list. */
  readonly partial: boolean;
}

const RESULT_EXTENSIONS =
  /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|tga|psd|mp3|wav|ogg|flac|m4a|mp4|webm|mov|glb|gltf|fbx|obj|blend|pdf|docx?|xlsx?|pptx?|csv|md)$/i;

/** Every file the thread's turns changed, the most recently changed first. */
export function threadWorkFiles(
  summaries: ReadonlyArray<ThreadCheckpointSummary>,
): ThreadWorkFiles {
  const byPath = new Map<string, ThreadWorkFile>();
  let partial = false;
  for (const summary of summaries) {
    const lists = [
      { files: summary.files, filesTotal: summary.filesTotal, folder: "" },
      ...(summary.repositories ?? []).map(({ files, filesTotal, relativePath, name }) => ({
        files,
        filesTotal,
        folder: relativePath ?? name,
      })),
    ];
    for (const { files, filesTotal, folder } of lists) {
      if (filesTotal !== undefined) partial = true;
      for (const file of files) {
        const path = repositoryFilePath(folder, file.path);
        const before = byPath.get(path);
        // Deleting first moves the file to the end, so the reversed list starts with the newest.
        byPath.delete(path);
        byPath.set(path, {
          path,
          additions: (before?.additions ?? 0) + file.additions,
          deletions: (before?.deletions ?? 0) + file.deletions,
          runId: summary.runId,
        });
      }
    }
  }
  const files = [...byPath.values()].toReversed();
  return {
    results: files.filter((file) => RESULT_EXTENSIONS.test(file.path)),
    changes: files.filter((file) => !RESULT_EXTENSIONS.test(file.path)),
    partial,
  };
}
