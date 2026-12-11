import { makeListCommand } from '../../helpers/command-factory.ts';

export const loadBalancersHealthEventsCommand = makeListCommand({
  name: 'health-events',
  description: 'List the failover history of a load balancer, newest first',
  columns: [
    { header: 'Occurred At', key: 'occurred_at' },
    { header: 'Type', key: 'type' },
    { header: 'Origin', key: 'origin' },
    { header: 'From', key: 'from_status' },
    { header: 'To', key: 'to_status' },
    { header: 'Reason', key: 'reason' },
  ],
  apiCall: (client, opts) =>
    client.get(`/load-balancers/${opts['lbId']}/health-events`, {
      destination_id: opts['destinationId'] as string | undefined,
    }),
  parentIdFlag: { name: 'lb-id', description: 'Load balancer ID' },
  options: [{ flags: '--destination-id <id>', description: 'Only the events of this destination' }],
});
