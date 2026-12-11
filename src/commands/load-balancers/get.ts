import { makeGetCommand } from '../../helpers/command-factory.ts';
import { describeFailover } from './update.ts';

export const loadBalancersGetCommand = makeGetCommand({
  name: 'get',
  description: 'Get load balancer details',
  displayFields: (item: Record<string, unknown>) => ({
    ID: item['id'],
    Name: item['display_name'] ?? item['name'],
    Type: item['type'],
    Failover: describeFailover(item['failover']),
    'Created At': item['created_at'],
  }),
  apiCall: (client, id) => client.get(`/load-balancers/${id}`),
});
