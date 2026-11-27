import type { SystemConfig } from 'src/dtos/config.dto.js';

/**
 * PrivoHub: when a workspace runs its scheduled maintenance.
 *
 * Upstream starts every scheduled job at a fixed wall-clock time: nightly tasks and the
 * library scan at 00:00, the database backup at 02:00 and all three integrity checks at
 * 03:00. Every workspace on the platform would then start the same work in the same minute.
 * PRIVOHUB_NIGHTLY_START (HH:MM, server time), set by the platform per workspace, moves
 * them to that workspace's own slot:
 *
 *   start          nightly tasks, library scan
 *   start + 1 h    integrity checks (missing, untracked, checksums)
 *
 * The checksum check reads original files, so it gets a short nightly budget. It keeps a
 * checkpoint and resumes from it on the next run, so the whole library is still covered,
 * spread over several nights instead of read in one.
 *
 * The built-in database backup is turned off: the platform backs up every workspace
 * database itself, and these copies would be written into the workspace's own storage.
 *
 * Unset or invalid leaves upstream behaviour untouched.
 */

export const PRIVOHUB_CHECKSUM_TIME_LIMIT_MS = 15 * 60 * 1000;

const INTEGRITY_OFFSET_MINUTES = 60;
const MINUTES_PER_DAY = 24 * 60;

/** Minutes after midnight, or undefined when the value is not a valid HH:MM. */
export const parseNightlyStart = (value: string | undefined): number | undefined => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value?.trim() ?? '');
  if (!match) {
    return undefined;
  }
  return Number(match[1]) * 60 + Number(match[2]);
};

const pad = (n: number) => String(n).padStart(2, '0');

const at = (minuteOfDay: number) => {
  const m = ((minuteOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return { hours: Math.floor(m / 60), minutes: m % 60 };
};

const asTime = (minuteOfDay: number) => {
  const { hours, minutes } = at(minuteOfDay);
  return `${pad(hours)}:${pad(minutes)}`;
};

const asDailyCron = (minuteOfDay: number) => {
  const { hours, minutes } = at(minuteOfDay);
  return `${minutes} ${hours} * * *`;
};

/** Applies the workspace's schedule to a built config. Returns whether anything was applied. */
export const applyPrivohubSchedule = (config: SystemConfig, value = process.env.PRIVOHUB_NIGHTLY_START): boolean => {
  const start = parseNightlyStart(value);
  if (start === undefined) {
    return false;
  }

  const integrity = asDailyCron(start + INTEGRITY_OFFSET_MINUTES);

  config.nightlyTasks.startTime = asTime(start);
  config.library.scan.cronExpression = asDailyCron(start);
  config.integrityChecks.missingFiles.cronExpression = integrity;
  config.integrityChecks.untrackedFiles.cronExpression = integrity;
  config.integrityChecks.checksumFiles.cronExpression = integrity;
  config.integrityChecks.checksumFiles.timeLimit = Math.min(
    config.integrityChecks.checksumFiles.timeLimit,
    PRIVOHUB_CHECKSUM_TIME_LIMIT_MS,
  );
  config.backup.database.enabled = false;

  return true;
};
