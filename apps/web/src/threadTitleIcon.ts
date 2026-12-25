import type { ProjectIconColor, ProjectIconOverride } from "@t3tools/contracts";

const EMOJI = String.raw`(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\u{fe0f}\u{1f3fb}-\u{1f3ff}]*(?:\u{200d}\p{Extended_Pictographic}[\u{fe0f}\u{1f3fb}-\u{1f3ff}]*)*)`;
const LEADING_EMOJI = new RegExp(String.raw`^\s*(${EMOJI})\s*(?=\S)`, "u");

// `words` match whole words; `stems` match the start of one, for Russian endings.
const topic = (
  name: string,
  color: ProjectIconColor,
  emoji: ReadonlyArray<string>,
  words: string,
  stems: string,
) => ({
  icon: { kind: "lucide", name, color } satisfies ProjectIconOverride,
  emoji,
  pattern: new RegExp(String.raw`(?<!\p{L})(?:(?:${words})(?!\p{L})|(?:${stems}))`, "iu"),
});

// The first topic a title mentions wins, so narrower ones come first.
const TOPICS = [
  topic(
    "bug",
    "gray",
    ["🐛", "🐞", "🧪", "✅"],
    "bugs?|qa|tests?|testing|баги?",
    "тест|провер|ошибк",
  ),
  topic(
    "music",
    "amber",
    ["🎵", "🎶", "🎼", "🔊", "🎧", "🎤"],
    "music|sounds?|audio|sfx|voice|звуки?",
    "музык|озвуч|звуков",
  ),
  topic(
    "lightbulb",
    "yellow",
    ["💡", "🔦", "🕯"],
    "lights?|lighting|ideas?|свет",
    "освещ|иде[яюие]",
  ),
  topic(
    "map",
    "emerald",
    ["🗺", "🌍", "🌎", "🌏", "🏰", "🏞"],
    "levels?|maps?|worlds?|мир|миры",
    "уров|карт[аыуе]|локаци|кладбищ",
  ),
  topic(
    "palette",
    "rose",
    ["🎨", "🖌", "🖼", "✏"],
    "arts?|design|sprites?|ui|арт|арты",
    "дизайн|портрет|спрайт|стил|рису",
  ),
  topic(
    "feather",
    "violet",
    ["📖", "📚", "📝", "✍", "🪶", "📜"],
    "story|lore|dialog(?:ue)?s?|quests?|plot|лор",
    "сюжет|диалог|истори|квест|сценар|текст",
  ),
  topic(
    "swords",
    "red",
    ["⚔", "🗡", "🛡", "👾", "💀"],
    "combat|battle|boss(?:es)?|enem(?:y|ies)|бой|враги?",
    "боев|босс|битв",
  ),
  topic(
    "code",
    "sky",
    ["💻", "👨‍💻", "👩‍💻", "⌨", "🔧", "🛠", "⚙"],
    "code|coding|scripts?|api|backend|frontend|refactor|фиксы?|код",
    "скрипт|систем|механик|сохранен",
  ),
  topic("star", "yellow", ["⭐", "🌟", "👑"], "general|main|общее|общий", "главн"),
  topic("rocket", "orange", ["🚀"], "release|deploy|launch|релизы?", "запуск|деплой"),
  topic("gamepad-2", "indigo", ["🎮", "🕹"], "games?|gameplay", "игр[аыуе]|геймпле"),
] as const;

const withoutVariation = (emoji: string) => emoji.replaceAll("\u{fe0f}", "");

/**
 * A thread's own icon, read from its title: a leading emoji, else the topic it mentions, else a
 * chat bubble. `title` drops the emoji the icon stands for.
 */
export function threadTitleIcon(title: string): { icon: ProjectIconOverride; title: string } {
  const lead = LEADING_EMOJI.exec(title);
  if (lead) {
    const emoji = lead[1]!;
    const known = TOPICS.find((entry) =>
      (entry.emoji as ReadonlyArray<string>).includes(withoutVariation(emoji)),
    );
    return { icon: known?.icon ?? { kind: "emoji", emoji }, title: title.slice(lead[0].length) };
  }
  const mentioned = TOPICS.find((entry) => entry.pattern.test(title));
  return {
    icon: mentioned?.icon ?? { kind: "lucide", name: "message-square", color: "teal" },
    title,
  };
}

/** The chat that hands out a project's work: its title has a star or a crown, or is just "General". */
export function isLeadThreadTitle(title: string): boolean {
  const { icon, title: name } = threadTitleIcon(title);
  return (
    icon.kind === "lucide" &&
    icon.name === "star" &&
    (name !== title || /^\s*(?:general|main|главный|главная|общее|общий)\s*$/iu.test(title))
  );
}
