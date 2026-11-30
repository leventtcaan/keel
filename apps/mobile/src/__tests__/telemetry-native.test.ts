/**
 * iOS's own crash and hang reports (MetricKit, K-1434, ADR-230 #11): the native module keeps their shape, and JavaScript turns
 * each into the contract's ClientError through the same allow list. A malformed one is dropped, never sent.
 */
import fs from 'node:fs';
import path from 'node:path';

import { cleanMessage } from '@/telemetry/clean';
import { nativeReports } from '@/telemetry/nativeDiagnostics';
import { telemetryParams } from '@/telemetry/params';

const crash = JSON.stringify({
  kind: 'crash',
  at: '2026-12-01T08:00:00Z',
  exceptionType: 1,
  signal: 11,
  frames: [
    { binary: 'NextCall', offset: 123456 },
    { binary: 'libsystem_kernel.dylib', offset: 42 },
    { binary: 'bal kaymak', offset: 7 },
  ],
});

test('a crash is NativeCrash with its exception and signal by name, frames as binary and offset', () => {
  const [report] = nativeReports([crash], telemetryParams);
  expect(report).toEqual({
    at: '2026-12-01T08:00:00.000Z',
    fatal: true,
    name: 'NativeCrash',
    message: 'EXC_BAD_ACCESS SIGSEGV',
    frames: ['at native (NextCall:0:123456)', 'at native (libsystem_kernel.dylib:0:42)'],
  });
  // What the app sends is what the server keeps: the message survives the allow list as it is.
  expect(cleanMessage(report.message, 300)).toBe(report.message);
});

test('a hang is NativeHang, not fatal; a number Apple has not named is unknown', () => {
  const [hang, odd] = nativeReports(
    [JSON.stringify({ kind: 'hang', at: '2026-12-01T08:00:00Z', frames: [] }), JSON.stringify({ kind: 'crash', at: '2026-12-01T08:00:00Z', exceptionType: 99 })],
    telemetryParams,
  );
  expect(hang).toMatchObject({ name: 'NativeHang', fatal: false, message: 'main thread hang', frames: [] });
  expect(odd).toMatchObject({ name: 'NativeCrash', message: 'unknown' });
});

test('anything malformed is dropped', () => {
  expect(nativeReports(['not json', JSON.stringify({ kind: 'other', at: '2026-12-01T08:00:00Z' }), JSON.stringify({ kind: 'crash', at: 'soon' })], telemetryParams)).toEqual([]);
});

test('the module is our own, for Apple only, and asks for nothing but MetricKit', () => {
  const dir = path.resolve(__dirname, '../../modules/metric-diagnostics');
  expect(JSON.parse(fs.readFileSync(path.join(dir, 'expo-module.config.json'), 'utf8'))).toEqual({ platforms: ['apple'], apple: { modules: ['MetricDiagnosticsModule'] } });
  const swift = fs.readFileSync(path.join(dir, 'ios/MetricDiagnosticsModule.swift'), 'utf8');
  expect(swift).toContain('MXMetricManager.shared.add');
  expect(swift).not.toMatch(/URLSession|http/i); // it sends nothing itself: JavaScript sends to our own server
});
