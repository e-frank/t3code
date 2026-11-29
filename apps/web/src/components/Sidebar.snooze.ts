import type { EnvironmentId } from "@t3tools/contracts";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import { msg } from "gt-react";
import {
  pickSnoozePreset as pickSharedSnoozePreset,
  resolveSnoozePresets as resolveSharedSnoozePresets,
  snoozeWakeLabel as sharedSnoozeWakeLabel,
  type SnoozePreset,
} from "@t3tools/client-runtime/state/thread-settled";

import { m, type MessageResolver } from "../i18n/messages";
import { getFormattingLocale } from "../i18n/runtime";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { serverEnvironment } from "../state/server";
import { formatShortTimestamp } from "../timestampFormat";
import { toastManager } from "./ui/toast";

export type { SnoozePreset };

/**
 * Fork: an indefinite snooze is a far wake time, so the server, the shelf order and the wake clocks
 * treat it like any other snooze, and only labels tell it apart. Close enough that upstream's
 * mobile app, which shows the days left, shows four digits.
 */
const INDEFINITE_SNOOZE_UNTIL = "2054-01-01T00:00:00.000Z";

export function isIndefiniteSnooze(snoozedUntil: string | null | undefined): boolean {
  return snoozedUntil != null && Date.parse(snoozedUntil) >= Date.parse(INDEFINITE_SNOOZE_UNTIL);
}

/** The shared wake label ("3h", "2d"), "∞" for an indefinite snooze. */
export function snoozeWakeLabel(
  ...args: Parameters<typeof sharedSnoozeWakeLabel>
): ReturnType<typeof sharedSnoozeWakeLabel> {
  return isIndefiniteSnooze(args[0]) ? "∞" : sharedSnoozeWakeLabel(...args);
}

/**
 * The snooze menu for a thread, from its environment's presets, read when the menu opens. The fork
 * adds "Indefinitely" last: the presets stop at 30 days.
 */
export function resolveSnoozePresets(
  now: Date,
  timestampFormat: TimestampFormat,
  environmentId: EnvironmentId,
  resolve: MessageResolver = m,
): ReadonlyArray<SnoozePreset> {
  return [
    ...resolveSharedSnoozePresets(now, snoozeOptions(timestampFormat, environmentId), resolve),
    {
      id: "indefinite",
      label: resolve(msg("Indefinitely")),
      whenLabel: "",
      snoozedUntil: INDEFINITE_SNOOZE_UNTIL,
    },
  ];
}

/** A shown menu choice as picked; see the shared `pickSnoozePreset`. */
export function pickSnoozePreset(
  shown: ReadonlyArray<SnoozePreset>,
  id: string,
  timestampFormat: TimestampFormat,
  environmentId: EnvironmentId,
  resolve: MessageResolver = m,
): SnoozePreset | undefined {
  const picked = pickSharedSnoozePreset({
    shown,
    id,
    now: new Date(),
    ...snoozeOptions(timestampFormat, environmentId),
    resolve,
  });
  if (!picked) {
    toastManager.add({
      type: "warning",
      title: resolve(msg("Could not snooze thread")),
      description: resolve(msg("That snooze time has passed. Choose another time.")),
    });
  }
  return picked;
}

function snoozeOptions(timestampFormat: TimestampFormat, environmentId: EnvironmentId) {
  const locale = getFormattingLocale();
  const presets = appAtomRegistry.get(
    serverEnvironment.settingsValueAtom(environmentId),
  )?.snoozePresets;
  return {
    ...(presets ? { presets } : {}),
    formatTime: (date: Date) => formatShortTimestamp(date.toISOString(), timestampFormat, locale),
    locale,
  };
}
