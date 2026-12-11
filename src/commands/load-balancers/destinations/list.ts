import { makeListCommand } from '../../../helpers/command-factory.ts';

export const destinationsListCommand = makeListCommand({
  name: 'list',
  description: 'List load balancer destinations',
  columns: [
    { header: 'ID', key: 'id' },
    { header: 'Service Type', key: 'service_type' },
    { header: 'Service ID', key: 'service_id' },
    { header: 'URL', key: 'url' },
    { header: 'Weight', key: 'weight' },
    { header: 'Enabled', key: 'is_enabled' },
    { header: 'Backup', key: 'is_backup' },
  ],
  apiCall: (client, opts) => client.get(`/load-balancers/${opts['lbId']}/destinations`),
  parentIdFlag: { name: 'lb-id', description: 'Load balancer ID' },
});
