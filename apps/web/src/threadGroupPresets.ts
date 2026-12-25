import type { ProjectIconColor, ThreadGroup } from "@t3tools/contracts";
import { msg, type useMessages } from "gt-react";

interface PresetIcon {
  readonly name: string;
  readonly color: ProjectIconColor;
}

// Fixed ids, so the same preset always means the same group.
// `was` is the icon threads saved before the presets were redrawn.
const PRESET_GROUPS: ReadonlyArray<{
  readonly id: string;
  readonly name: string;
  readonly icon: PresetIcon;
  readonly was: PresetIcon | null;
}> = [
  {
    id: "preset-story",
    name: msg("Story"),
    icon: { name: "feather", color: "violet" },
    was: { name: "book-open", color: "amber" },
  },
  { id: "preset-art", name: msg("Art"), icon: { name: "palette", color: "rose" }, was: null },
  {
    id: "preset-code",
    name: msg("Code"),
    icon: { name: "code", color: "sky" },
    was: { name: "braces", color: "sky" },
  },
  { id: "preset-levels", name: msg("Levels"), icon: { name: "map", color: "emerald" }, was: null },
  {
    id: "preset-sound",
    name: msg("Sound"),
    icon: { name: "music", color: "amber" },
    was: { name: "music", color: "violet" },
  },
  {
    id: "preset-testing",
    name: msg("Testing"),
    icon: { name: "bug", color: "gray" },
    was: { name: "bug", color: "orange" },
  },
];

/** The group with its preset's current icon, unless the user picked another one. */
export function withPresetIcon(group: ThreadGroup): ThreadGroup {
  const preset = PRESET_GROUPS.find((entry) => entry.id === group.id);
  const { icon } = group;
  if (!preset?.was || icon?.kind !== "lucide") return group;
  return icon.name === preset.was.name && icon.color === preset.was.color
    ? { ...group, icon: { kind: "lucide", ...preset.icon } }
    : group;
}

/** Every preset, named and drawn as its listed group when one exists. */
export function presetThreadGroups(
  m: ReturnType<typeof useMessages>,
  listed: ReadonlyArray<ThreadGroup>,
): ReadonlyArray<ThreadGroup> {
  return PRESET_GROUPS.map((preset) => {
    const group = listed.find((entry) => entry.id === preset.id);
    return group
      ? withPresetIcon(group)
      : { id: preset.id, name: m(preset.name), icon: { kind: "lucide", ...preset.icon } };
  });
}
