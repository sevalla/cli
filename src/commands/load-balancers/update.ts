import { makeUpdateCommand } from '../../helpers/command-factory.ts';
import { SevallaCliError } from '../../errors/cli-error.ts';

function parseFailover(raw: unknown): unknown {
  try {
    return JSON.parse(raw as string);
  } catch {
    throw new SevallaCliError('--failover must be valid JSON.');
  }
}

export const loadBalancersUpdateCommand = makeUpdateCommand({
  name: 'update',
  description: 'Update a load balancer',
  options: [
    { flags: '--display-name <name>', description: 'Display name' },
    { flags: '--type <type>', description: 'Load balancer type (DEFAULT, GEO)' },
    {
      flags: '--failover <json>',
      description:
        'Failover settings as JSON, replacing the stored ones: {"enabled": true, "rules": [{"mode": "ENFORCE", "metric": "STATUS_SHARE", "match": ["unreachable", "503"], "above_pct": 50, "window_s": 60}]}',
    },
  ],
  displayFields: (item: Record<string, unknown>) => ({
    ID: item['id'],
    Name: item['display_name'],
    Failover: describeFailover(item['failover']),
  }),
  apiCall: (client, id, opts) => {
    const body: Record<string, unknown> = {};
    if (opts['displayName']) body['display_name'] = opts['displayName'];
    if (opts['type']) body['type'] = opts['type'];
    if (opts['failover'] !== undefined) body['failover'] = parseFailover(opts['failover']);
    return client.patch(`/load-balancers/${id}`, body);
  },
});

export function describeFailover(failover: unknown): string {
  if (!failover) return 'not configured';
  const { enabled, rules } = failover as { enabled: boolean; rules: unknown[] };
  return `${enabled ? 'enabled' : 'disabled'}, ${rules.length} rule${rules.length === 1 ? '' : 's'}`;
}
