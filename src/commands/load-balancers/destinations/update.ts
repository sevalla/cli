import { makeSubResourceActionCommand } from '../../../helpers/command-factory.ts';
import { SevallaCliError } from '../../../errors/cli-error.ts';
import { parseBool } from '../../../helpers/validate.ts';

export const destinationsUpdateCommand = makeSubResourceActionCommand({
  name: 'update',
  description: 'Update the weight, URL, coordinates or backup flag of a load balancer destination',
  parentIdName: 'lb-id',
  childIdName: 'destination-id',
  options: [
    { flags: '--weight <weight>', description: 'Traffic weight for weighted routing (0-100)' },
    { flags: '--url <url>', description: 'URL of an EXTERNAL destination' },
    { flags: '--latitude <lat>', description: 'Latitude for GEO routing' },
    { flags: '--longitude <lng>', description: 'Longitude for GEO routing' },
    {
      flags: '--backup <bool>',
      description: 'Make it a backup (true) or a primary (false) destination',
    },
  ],
  apiCall: (client, parentId, childId, opts) => {
    const body: Record<string, unknown> = {};
    if (opts['weight'] !== undefined) body['weight'] = Number(opts['weight']);
    if (opts['url'] !== undefined) body['url'] = opts['url'];
    if (opts['latitude'] !== undefined) body['latitude'] = Number(opts['latitude']);
    if (opts['longitude'] !== undefined) body['longitude'] = Number(opts['longitude']);
    if (opts['backup'] !== undefined) body['is_backup'] = parseBool(opts['backup'], '--backup');
    if (Object.keys(body).length === 0) {
      throw new SevallaCliError(
        'Nothing to update. Pass --weight, --url, --latitude, --longitude or --backup.',
      );
    }
    return client.patch(`/load-balancers/${parentId}/destinations/${childId}`, body);
  },
  successMessage: 'Destination updated.',
  spinnerText: 'Updating...',
});
