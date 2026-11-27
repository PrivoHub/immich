import { cloneDeep } from 'lodash-es';
import { describe, expect, it } from 'vitest';
import { defaults } from 'src/dtos/config.dto.js';
import {
  PRIVOHUB_CHECKSUM_TIME_LIMIT_MS,
  applyPrivohubSchedule,
  parseNightlyStart,
} from 'src/utils/privohub-schedule.js';

describe('privohub-schedule', () => {
  describe('parseNightlyStart', () => {
    it.each([
      ['00:00', 0],
      ['21:35', 21 * 60 + 35],
      ['23:59', 23 * 60 + 59],
      [' 01:05 ', 65],
    ])('parses %s', (value, expected) => {
      expect(parseNightlyStart(value)).toBe(expected);
    });

    it.each([undefined, '', '24:00', '1:05', '12:60', '12:5', 'noon', '12:00:00'])('rejects %s', (value) => {
      expect(parseNightlyStart(value)).toBeUndefined();
    });
  });

  it('leaves the upstream schedule alone when unset or invalid', () => {
    for (const value of [undefined, '', 'nope']) {
      const config = cloneDeep(defaults);
      expect(applyPrivohubSchedule(config, value)).toBe(false);
      expect(config).toEqual(defaults);
    }
  });

  it('moves every scheduled job to the slot', () => {
    const config = cloneDeep(defaults);
    expect(applyPrivohubSchedule(config, '21:35')).toBe(true);

    expect(config.nightlyTasks.startTime).toBe('21:35');
    expect(config.library.scan.cronExpression).toBe('35 21 * * *');
    expect(config.integrityChecks.missingFiles.cronExpression).toBe('35 22 * * *');
    expect(config.integrityChecks.untrackedFiles.cronExpression).toBe('35 22 * * *');
    expect(config.integrityChecks.checksumFiles.cronExpression).toBe('35 22 * * *');
  });

  it('wraps the integrity checks past midnight', () => {
    const config = cloneDeep(defaults);
    applyPrivohubSchedule(config, '23:20');
    expect(config.nightlyTasks.startTime).toBe('23:20');
    expect(config.integrityChecks.checksumFiles.cronExpression).toBe('20 0 * * *');
  });

  it('caps the checksum budget and keeps the checks themselves on', () => {
    const config = cloneDeep(defaults);
    applyPrivohubSchedule(config, '00:00');
    expect(config.integrityChecks.checksumFiles.timeLimit).toBe(PRIVOHUB_CHECKSUM_TIME_LIMIT_MS);
    expect(config.integrityChecks.checksumFiles.percentageLimit).toBe(
      defaults.integrityChecks.checksumFiles.percentageLimit,
    );
    expect(config.integrityChecks.checksumFiles.enabled).toBe(true);
    expect(config.integrityChecks.missingFiles.enabled).toBe(true);
    expect(config.integrityChecks.untrackedFiles.enabled).toBe(true);
  });

  it('never raises a shorter checksum budget', () => {
    const config = cloneDeep(defaults);
    config.integrityChecks.checksumFiles.timeLimit = 60_000;
    applyPrivohubSchedule(config, '00:00');
    expect(config.integrityChecks.checksumFiles.timeLimit).toBe(60_000);
  });

  it('turns the built-in database backup off', () => {
    const config = cloneDeep(defaults);
    config.backup.database.enabled = true;
    applyPrivohubSchedule(config, '02:10');
    expect(config.backup.database.enabled).toBe(false);
  });
});
