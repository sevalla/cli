import { describe, it, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadBalancersUpdateCommand } from '../../../src/commands/load-balancers/update.ts';
import { loadBalancersGetCommand } from '../../../src/commands/load-balancers/get.ts';
import { loadBalancersHealthCommand } from '../../../src/commands/load-balancers/health.ts';
import { loadBalancersHealthEventsCommand } from '../../../src/commands/load-balancers/health-events.ts';
import { destinationsCreateCommand } from '../../../src/commands/load-balancers/destinations/create.ts';
import { destinationsGetCommand } from '../../../src/commands/load-balancers/destinations/get.ts';
import { destinationsUpdateCommand } from '../../../src/commands/load-balancers/destinations/update.ts';

const LB = 'fb5e5168-4281-4bec-94c5-0d1584e9e657';
const DEST = '3c1e1f4a-9a8b-4c2d-8e7f-6a5b4c3d2e1f';
const failover = {
  enabled: true,
  rules: [
    {
      id: 'region-down',
      mode: 'ENFORCE',
      metric: 'STATUS_SHARE',
      match: ['unreachable'],
      slower_than_ms: null,
      above_pct: 50,
      window_s: 60,
    },
  ],
};
const destination = {
  id: DEST,
  service_id: null,
  service_type: 'EXTERNAL',
  is_enabled: true,
  weight: 40,
  url: 'https://example.com',
  latitude: null,
  longitude: null,
  is_backup: true,
};

describe('Load balancer failover and health commands', () => {
  let fetchMock: ReturnType<typeof mock.fn>;
  let logMock: ReturnType<typeof mock.fn>;
  let errorMock: ReturnType<typeof mock.fn>;
  const isTTY = process.stdout.isTTY;

  function respond(body: unknown, status = 200): void {
    fetchMock.mock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
  }

  function request(): { url: URL; method: string; body: unknown } {
    const [url, init] = fetchMock.mock.calls[0]?.arguments as [string, RequestInit];
    return {
      url: new URL(url),
      method: init.method ?? 'GET',
      body: init.body ? JSON.parse(init.body as string) : undefined,
    };
  }

  function printed(output: ReturnType<typeof mock.fn>): string {
    return output.mock.calls.map((call) => call.arguments.join(' ')).join('\n');
  }

  beforeEach(() => {
    process.env['SEVALLA_API_TOKEN'] = 'tok';
    fetchMock = mock.fn();
    logMock = mock.fn();
    errorMock = mock.fn();
    mock.method(globalThis, 'fetch', fetchMock);
    mock.method(process, 'exit', () => {
      throw new Error('exit');
    });
    mock.method(console, 'log', logMock);
    mock.method(console, 'error', errorMock);
    mock.method(
      process.stderr,
      'write',
      mock.fn(() => true),
    );
  });

  afterEach(() => {
    mock.restoreAll();
    process.stdout.isTTY = isTTY;
  });

  it('sends --failover as the failover object of the update', async () => {
    respond({ id: LB, failover });
    await loadBalancersUpdateCommand.parseAsync(
      [LB, '--failover', JSON.stringify(failover), '--json'],
      {
        from: 'user',
      },
    );
    const { url, method, body } = request();
    assert.equal(method, 'PATCH');
    assert.match(url.pathname, new RegExp(`/load-balancers/${LB}$`));
    assert.deepEqual(body, { failover });
  });

  it('rejects --failover that is not JSON without calling the API', async () => {
    await assert.rejects(
      loadBalancersUpdateCommand.parseAsync([LB, '--failover', '{nope', '--json'], {
        from: 'user',
      }),
      /exit/,
    );
    assert.equal(fetchMock.mock.callCount(), 0);
    assert.match(printed(logMock) + printed(errorMock), /--failover must be valid JSON/);
  });

  it('shows the failover state in get', async () => {
    process.stdout.isTTY = true;
    respond({ id: LB, display_name: 'lb', type: 'DEFAULT', failover });
    await loadBalancersGetCommand.parseAsync([LB], { from: 'user' });
    assert.match(printed(logMock), /enabled, 1 rule/);

    respond({ id: LB, display_name: 'lb', type: 'DEFAULT', failover: null });
    await loadBalancersGetCommand.parseAsync([LB], { from: 'user' });
    assert.match(printed(logMock), /not configured/);
  });

  it('lists the destination health without pagination', async () => {
    const health = [
      { destination_id: DEST, status: 'HEALTHY', since: null, until: null, reason: null },
    ];
    respond({ data: health });
    await loadBalancersHealthCommand.parseAsync(['--lb-id', LB, '--json'], { from: 'user' });
    const { url } = request();
    assert.match(url.pathname, new RegExp(`/load-balancers/${LB}/health$`));
    assert.equal(url.search, '');
    assert.deepEqual(JSON.parse(printed(logMock)), health);
  });

  it('lists the health events of one destination a page at a time', async () => {
    respond({ data: [], total: 0, offset: 25, limit: 25 });
    await loadBalancersHealthEventsCommand.parseAsync(
      ['--lb-id', LB, '--destination-id', DEST, '--page', '2', '--json'],
      { from: 'user' },
    );
    const { url } = request();
    assert.match(url.pathname, new RegExp(`/load-balancers/${LB}/health-events$`));
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      limit: '25',
      offset: '25',
      destination_id: DEST,
    });
  });

  it('creates a backup destination with --backup true', async () => {
    respond(destination);
    await destinationsCreateCommand.parseAsync(
      [
        LB,
        '--service-type',
        'EXTERNAL',
        '--url',
        'https://example.com',
        '--backup',
        'true',
        '--json',
      ],
      { from: 'user' },
    );
    assert.deepEqual(request().body, {
      service_type: 'EXTERNAL',
      url: 'https://example.com',
      is_backup: true,
    });
  });

  it('gets one destination', async () => {
    respond(destination);
    await destinationsGetCommand.parseAsync([LB, DEST, '--json'], { from: 'user' });
    assert.match(request().url.pathname, new RegExp(`/load-balancers/${LB}/destinations/${DEST}$`));
    assert.deepEqual(JSON.parse(printed(logMock)), destination);
  });

  it('updates only the fields passed to destinations update', async () => {
    respond(destination);
    await destinationsUpdateCommand.parseAsync(
      [LB, DEST, '--weight', '0', '--backup', 'false', '--json'],
      {
        from: 'user',
      },
    );
    const { url, method, body } = request();
    assert.equal(method, 'PATCH');
    assert.match(url.pathname, new RegExp(`/load-balancers/${LB}/destinations/${DEST}$`));
    assert.deepEqual(body, { weight: 0, is_backup: false });
  });

  it('refuses a destination update without fields and a bad --backup value', async () => {
    await assert.rejects(
      destinationsUpdateCommand.parseAsync([LB, DEST, '--json'], { from: 'user' }),
      /exit/,
    );
    await assert.rejects(
      destinationsUpdateCommand.parseAsync([LB, DEST, '--backup', 'yes', '--json'], {
        from: 'user',
      }),
      /exit/,
    );
    assert.equal(fetchMock.mock.callCount(), 0);
    assert.match(printed(logMock) + printed(errorMock), /Nothing to update/);
    assert.match(printed(logMock) + printed(errorMock), /--backup must be true or false/);
  });
});
