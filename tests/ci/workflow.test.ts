import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';

interface Step {
  name?: string;
  run?: string;
  uses?: string;
  id?: string;
  if?: string;
  'continue-on-error'?: boolean;
  env?: Record<string, string>;
}
const workflow = parse(readFileSync(new URL('../../.github/workflows/build.yml', import.meta.url), 'utf8'));
const steps: Step[] = workflow.jobs.build.steps;
const indexOf = (predicate: (s: Step) => boolean) => steps.findIndex(predicate);

describe('build workflow', () => {
  it('runs on schedule, manually and on pack-updated dispatches', () => {
    expect(workflow.on.schedule[0].cron).toBe('0 * * * *');
    expect(workflow.on.workflow_dispatch.inputs.force.type).toBe('boolean');
    expect(workflow.on.repository_dispatch.types).toEqual(['pack-updated']);
  });

  it('runs the tests before deploying', () => {
    const test = indexOf((s) => s.run === 'npm test');
    const deploy = indexOf((s) => (s.run ?? '').includes('wrangler pages deploy'));
    expect(test).toBeGreaterThan(-1);
    expect(deploy).toBeGreaterThan(test);
  });

  it('deploys even when a pack failed, then fails the job', () => {
    const build = indexOf((s) => s.id === 'index');
    const deploy = indexOf((s) => (s.run ?? '').includes('wrangler pages deploy'));
    const fail = indexOf((s) => (s.run ?? '').includes('exit 1'));
    expect(steps[build]?.['continue-on-error']).toBe(true);
    expect(fail).toBeGreaterThan(deploy);
    expect(steps[fail]?.if).toContain("steps.index.outcome == 'failure'");
  });

  it('forces a rebuild from the manual input or the dispatch payload', () => {
    const build = steps.find((s) => s.id === 'index');
    expect(build?.run).toContain('--force');
    expect(build?.env?.FORCE).toContain('inputs.force');
    expect(build?.env?.FORCE).toContain('client_payload.force');
  });

  it('serializes runs so deploys do not overlap', () => {
    expect(workflow.concurrency.group).toBe('index-build');
  });

  it('only deploys when an index was written', () => {
    const deploy = steps.find((s) => (s.run ?? '').includes('wrangler pages deploy'));
    expect(deploy?.if).toContain("hashFiles('dist/index.json')");
  });
});
