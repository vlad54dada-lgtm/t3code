import { useAtomValue } from "@effect/atom-react";
import { refreshUsageLimits } from "@t3tools/client-runtime/state/usage";
import { ProviderDriverKind, type ServerProviderUsageWindow } from "@t3tools/contracts";
import {
  collectLimitAccounts,
  type LimitAccount,
  remainingPercent,
} from "@t3tools/shared/usageLimits";
import { formatResetsIn, limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { GaugeIcon } from "lucide-react";
import { Fragment, useRef, useState } from "react";

import { usePrimarySettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { formatUpcomingTimestamp } from "../../timestampFormat";
import { ClaudeAI, OpenAI } from "../Icons";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { RefreshIcon } from "../ui/refresh-icon";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebarMobile } from "../ui/sidebar";

const LIMIT_PROVIDERS = [
  { driver: ProviderDriverKind.make("claudeAgent"), name: "Claude", Icon: ClaudeAI },
  { driver: ProviderDriverKind.make("codex"), name: "ChatGPT", Icon: OpenAI },
] as const;

const WINDOW_ORDER = { session: 0, weekly: 1, monthly: 2, other: 3 } as const;
const SESSION_MINUTES = 300;

const usedPercentOf = (window: ServerProviderUsageWindow) => 100 - remainingPercent(window);

function fullestPercentOf({ limits }: LimitAccount) {
  return limits.windows.length > 0 ? Math.max(...limits.windows.map(usedPercentOf)) : null;
}

function levelClassName(used: number, calm: string) {
  return used >= 90 ? "text-error-foreground" : used >= 70 ? "text-warning-foreground" : calm;
}

function LimitWindow({ window, now }: { window: ServerProviderUsageWindow; now: number }) {
  const gt = useGT();
  const m = useMessages();
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const used = usedPercentOf(window);
  const label =
    window.kind === "session" && (window.windowDurationMins ?? SESSION_MINUTES) === SESSION_MINUTES
      ? gt`5 hours`
      : window.kind !== "weekly"
        ? window.label
        : window.label === "Weekly"
          ? gt({ context: "usage limit window" })`Week`
          : gt({ context: "weekly usage limit of one model" })`Week, ${{ model: window.label }}`;
  const resetsIn = formatResetsIn(window, now, m);
  const resetsAt =
    window.resetsAt && Date.parse(window.resetsAt) > now
      ? formatUpcomingTimestamp(window.resetsAt, timestampFormat, now, undefined, m)
      : null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium">{label}</span>
        <span
          className={cn(
            "shrink-0 font-semibold tabular-nums",
            levelClassName(used, "text-foreground"),
          )}
        >
          {gt`${{ used }}% used`}
        </span>
      </div>
      {/* An untouched window stays one line, so several accounts fit without scrolling. */}
      {used > 0 ? (
        <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
          <div
            className={cn(
              "h-full rounded-full bg-current",
              levelClassName(used, "text-foreground/70"),
            )}
            style={{ width: `${used}%` }}
          />
        </div>
      ) : null}
      {used > 0 && resetsIn ? (
        <div className="flex justify-between gap-3 text-xs text-muted-foreground tabular-nums">
          <span>{resetsIn}</span>
          <span>{resetsAt}</span>
        </div>
      ) : null}
    </div>
  );
}

function AccountLimits({
  account,
  now,
  named,
}: {
  account: LimitAccount;
  now: number;
  named: boolean;
}) {
  const windows = account.limits.windows.toSorted(
    (left, right) => WINDOW_ORDER[left.kind] - WINDOW_ORDER[right.kind],
  );
  return (
    <>
      {named ? (
        <span className="truncate text-xs text-muted-foreground">
          {account.displayName ?? account.sourceLabel ?? account.environments[0]?.label}
        </span>
      ) : null}
      {/* Providers leave the 5-hour window out while it has nothing to report. */}
      {windows.some((window) => window.kind === "session") ? null : (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-medium">
            <T>5 hours</T>
          </span>
          <span className="text-xs text-muted-foreground">
            <T context="usage limit with no reading">no data</T>
          </span>
        </div>
      )}
      {windows.map((window) => (
        <LimitWindow key={window.id} window={window} now={now} />
      ))}
    </>
  );
}

/** The sidebar's limits row: the fullest limit of each account, and all of them on click. */
export function SidebarLimits() {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const popupRef = useRef<HTMLDivElement>(null);

  const accounts = collectLimitAccounts(presentations);
  const servers = [...presentations.values()].flatMap(
    (presentation) => presentation.serverConfig?.providers ?? [],
  );
  const providers = LIMIT_PROVIDERS.flatMap((provider) => {
    const own = accounts.filter((account) => account.driver === provider.driver);
    const server = servers.find(
      (entry) => entry.driver === provider.driver && entry.enabled && entry.installed,
    );
    if (own.length === 0 && !server) return [];
    return [
      {
        ...provider,
        accounts: own,
        notice:
          own.length > 0
            ? null
            : ((server?.usageLimits ? limitsNotice(server.usageLimits, m) : null) ??
              gt`No limits reported yet.`),
      },
    ];
  });
  if (providers.length === 0) return null;

  const refresh = async (automatic: boolean) => {
    setRefreshing(true);
    try {
      await Promise.all(
        Array.from(presentations.keys(), (environmentId) =>
          refreshUsageLimits(
            environmentId,
            () =>
              refreshProviders({
                environmentId,
                input: { limitsOnly: true, fresh: !automatic },
              }),
            automatic,
          ),
        ),
      );
    } finally {
      setNow(Date.now());
      setRefreshing(false);
    }
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) return;
            setNow(Date.now());
            void refresh(true);
          }}
        >
          <PopoverTrigger
            render={<SidebarMenuButton variant="outline" className="h-auto min-h-8" />}
          >
            <GaugeIcon />
            {/* The numbers take a second line once the sidebar cannot fit every account beside the label. */}
            <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <span className="font-medium text-sidebar-foreground">
                <T context="button that lists the usage limits of the subscriptions">Limits</T>
              </span>
              <span className="flex items-center gap-1 text-xs font-medium tabular-nums">
                {providers.map(({ driver, name, Icon, accounts: own }) => (
                  <span
                    key={driver}
                    className="flex items-center gap-0.5 text-sidebar-muted-foreground"
                  >
                    <Icon role="img" aria-label={name} className="size-3" />
                    {own.length === 0 ? "–" : null}
                    {own.map((account, index) => {
                      const fullest = fullestPercentOf(account);
                      return (
                        <Fragment key={account.key}>
                          {index > 0 ? <span className="opacity-50">·</span> : null}
                          <span className={levelClassName(fullest ?? 0, "")}>{fullest ?? "–"}</span>
                        </Fragment>
                      );
                    })}
                  </span>
                ))}
              </span>
            </span>
          </PopoverTrigger>
          {/* The refresh button is disabled while opening, and focus on the last button would scroll past the accounts. */}
          <PopoverPopup
            ref={popupRef}
            initialFocus={popupRef}
            side="top"
            align="start"
            width="md"
            sideOffset={8}
          >
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <PopoverTitle>
                  <T>Usage limits</T>
                </PopoverTitle>
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={gt`Refresh limits`}
                  disabled={refreshing}
                  onClick={() => void refresh(false)}
                >
                  <RefreshIcon refreshing={refreshing} />
                </Button>
              </div>
              {providers.map(({ driver, name, Icon, accounts: own, notice }) => (
                <section key={driver} aria-label={name} className="flex flex-col gap-3">
                  <h3 className="flex items-center gap-2 border-t border-border/60 pt-3 text-sm font-semibold">
                    <Icon aria-hidden className="size-4" />
                    {name}
                  </h3>
                  {notice ? <p className="text-xs text-muted-foreground">{notice}</p> : null}
                  {own.map((account) => (
                    <AccountLimits
                      key={account.key}
                      account={account}
                      now={now}
                      named={own.length > 1}
                    />
                  ))}
                </section>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  if (isMobile) setOpenMobile(false);
                  void navigate({ to: "/usage" });
                }}
              >
                <T>Open detailed usage</T>
              </Button>
            </div>
          </PopoverPopup>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
