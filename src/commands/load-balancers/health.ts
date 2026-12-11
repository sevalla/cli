import { makeListCommand } from '../../helpers/command-factory.ts';

export const loadBalancersHealthCommand = makeListCommand({
  name: 'health',
  description:
    'Show the failover health of each enabled destination (empty unless failover is enabled with an ENFORCE rule)',
  columns: [
    { header: 'Destination ID', key: 'destination_id' },
    { header: 'Status', key: 'status' },
    { header: 'Since', key: 'since' },
    { header: 'Until', key: 'until' },
    { header: 'Reason', key: 'reason' },
  ],
  apiCall: (client, opts) => client.get(`/load-balancers/${opts['lbId']}/health`),
  parentIdFlag: { name: 'lb-id', description: 'Load balancer ID' },
  paginated: false,
});
