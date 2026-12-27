import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import type { ProjectReadFileResult, ScopedProjectRef } from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { AsyncResult, Atom } from "effect/reactivity";
import { T, useGT, Var } from "gt-react";
import { CreditCardIcon, ServerIcon, WalletIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useFormattingLocale } from "../../i18n/I18nProvider";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { useProject } from "../../state/entities";
import { useFilesystemReadAccess } from "../../state/filesystem";
import { projectEnvironment } from "../../state/projects";
import { ClaudeAI, OpenAI } from "../Icons";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";

/** The project's agents keep this file; a project without one has no spending row. */
const BUDGET_FILE = "studio/budget.json";
const BUDGET_REFRESH_MS = 60_000;

const Pot = Schema.Struct({ limit: Schema.Finite, spent: Schema.Finite });
const Budget = Schema.Struct({
  /** Name, dollars a month, and what it is. */
  month: Schema.Array(
    Schema.Tuple([Schema.String, Schema.Finite, Schema.optionalKey(Schema.String)]),
  ),
  card: Schema.optionalKey(Pot),
  reserve: Schema.optionalKey(Pot),
  /** Name, dollars, and when it was paid. */
  before: Schema.optionalKey(
    Schema.Array(Schema.Tuple([Schema.String, Schema.Finite, Schema.optionalKey(Schema.String)])),
  ),
});
const decodeBudget = Schema.decodeUnknownOption(Schema.fromJsonString(Budget));

const NO_FILE_ATOM = Atom.make(AsyncResult.initial<ProjectReadFileResult, never>(false));

// Neighbours stay apart for colour-blind readers; every row also names its amount.
const SHARE_COLORS = ["#d97757", "#3987e5", "#199e70", "#c98500", "#9085e9"] as const;
const REST_COLOR = "#8a8a8a";

function PayeeIcon({ name }: { name: string }) {
  const Icon = /claude|anthropic/iu.test(name)
    ? ClaudeAI
    : /chatgpt|openai|codex/iu.test(name)
      ? OpenAI
      : /сервер|server|hosting|хостинг/iu.test(name)
        ? ServerIcon
        : CreditCardIcon;
  return <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />;
}

const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

function SpentOf({
  label,
  pot,
  amount,
  dollars,
}: {
  label: ReactNode;
  pot: typeof Pot.Type;
  amount: (value: number) => string;
  dollars: (value: number) => string;
}) {
  const share = pot.limit > 0 ? Math.min(100, Math.max(0, (pot.spent / pot.limit) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium">{label}</span>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          <T context="money spent out of a set sum">
            <span className="font-semibold text-foreground">
              <Var>{amount(pot.spent)}</Var>
            </span>{" "}
            of <Var>{dollars(pot.limit)}</Var>
          </T>
        </span>
      </div>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
        {share > 0 ? (
          <div
            className="h-full min-w-1 rounded-full bg-foreground/70"
            style={{ width: `${share}%` }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** What the project costs its owner: the monthly total, and where it goes on click. */
export function SidebarBudget({ projectRef }: { projectRef: ScopedProjectRef | null }) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const project = useProject(projectRef);
  const { canReadFiles } = useFilesystemReadAccess(project?.environmentId ?? null);
  const atom =
    project && canReadFiles
      ? projectEnvironment.readFile({
          environmentId: project.environmentId,
          input: { cwd: project.workspaceRoot, relativePath: BUDGET_FILE, allowMissing: true },
        })
      : NO_FILE_ATOM;
  const file = AsyncResult.getOrElse(useAtomValue(atom), () => null);
  const refresh = useAtomRefresh(atom);
  const [open, setOpen] = useState(false);
  useLiveRefresh(refresh, {
    enabled: project !== null && canReadFiles,
    key: `budget:${project?.environmentId}:${project?.id}`,
    intervalMs: BUDGET_REFRESH_MS,
  });

  if (!project || !file || file.exists === false) return null;

  const budget = Option.getOrNull(decodeBudget(file.contents));
  const amountFormat = {
    maximumFractionDigits: 2,
    trailingZeroDisplay: "stripIfInteger",
  } as const;
  const amount = new Intl.NumberFormat(locale, { ...amountFormat, minimumFractionDigits: 2 })
    .format;
  const dollars = new Intl.NumberFormat(locale, {
    ...amountFormat,
    style: "currency",
    currency: "USD",
    currencyDisplay: "narrowSymbol",
  }).format;
  const total = budget?.month.reduce((sum, [, value]) => sum + value, 0) ?? 0;
  const shares = (budget?.month ?? []).map(([name, value, detail], index) => ({
    name: capitalized(name),
    value,
    detail,
    color: SHARE_COLORS[index] ?? REST_COLOR,
  }));

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (next) refresh();
          }}
        >
          <PopoverTrigger render={<SidebarMenuButton variant="outline" />}>
            <WalletIcon />
            <span className="min-w-0 flex-1 truncate font-medium text-sidebar-foreground">
              <T context="button that lists what the project costs">Spending</T>
            </span>
            <span className="shrink-0 text-xs text-sidebar-muted-foreground tabular-nums">
              {budget ? (
                <T context="money spent every month">
                  <span className="text-sm font-semibold text-sidebar-foreground">
                    <Var>{dollars(total)}</Var>
                  </span>{" "}
                  a month
                </T>
              ) : (
                "–"
              )}
            </span>
          </PopoverTrigger>
          <PopoverPopup side="top" align="start" width="md" sideOffset={8}>
            <div className="flex flex-col gap-4">
              <div className="flex items-baseline justify-between gap-3">
                <PopoverTitle>
                  <T context="button that lists what the project costs">Spending</T>
                </PopoverTitle>
                <span className="min-w-0 truncate text-xs text-muted-foreground">
                  {project.title}
                </span>
              </div>
              {budget ? (
                <>
                  <div className="flex items-baseline gap-2 text-sm text-muted-foreground">
                    <T context="money spent every month">
                      <span className="text-3xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
                        <Var>{dollars(total)}</Var>
                      </span>{" "}
                      a month
                    </T>
                  </div>
                  <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
                    {shares.map(({ name, value, color }) =>
                      value > 0 ? (
                        <div
                          key={name}
                          className="min-w-1 basis-0 rounded-xs"
                          style={{ flexGrow: value, backgroundColor: color }}
                        />
                      ) : null,
                    )}
                  </div>
                  <ul className="flex flex-col gap-3 text-sm">
                    {shares.map(({ name, value, detail, color }) => (
                      <li key={name} className="flex items-start gap-2.5">
                        <PayeeIcon name={name} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 font-medium">
                            <span className="min-w-0 truncate">{name}</span>
                            <span
                              aria-hidden
                              className="size-2 shrink-0 rounded-xs"
                              style={{ backgroundColor: color }}
                            />
                          </div>
                          {detail ? (
                            <div className="text-xs text-muted-foreground">{detail}</div>
                          ) : null}
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {dollars(value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {budget.card || budget.reserve ? (
                    <div className="flex flex-col gap-3 border-t border-border/60 pt-3">
                      {budget.card ? (
                        <SpentOf
                          label={<T context="rented by the hour">Graphics card</T>}
                          pot={budget.card}
                          amount={amount}
                          dollars={dollars}
                        />
                      ) : null}
                      {budget.reserve ? (
                        <SpentOf
                          label={<T context="money set aside">Reserve</T>}
                          pot={budget.reserve}
                          amount={amount}
                          dollars={dollars}
                        />
                      ) : null}
                    </div>
                  ) : null}
                  {budget.before?.length ? (
                    <div className="flex flex-col gap-1.5 border-t border-border/60 pt-3 text-xs text-muted-foreground">
                      {budget.before.map(([name, value, when]) => (
                        <div key={`${name}:${when}`} className="flex justify-between gap-3">
                          <span className="min-w-0">
                            {gt({
                              context: "money already paid",
                            })`Earlier: ${{ what: when ? `${name}, ${when}` : name }}`}
                          </span>
                          <span className="shrink-0 tabular-nums">{dollars(value)}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {gt`Could not read the amounts in ${{ file: BUDGET_FILE }}.`}
                </p>
              )}
            </div>
          </PopoverPopup>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
