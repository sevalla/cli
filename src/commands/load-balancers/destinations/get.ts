import { Command } from 'commander';
import { createClient } from '../../../client/api-client.ts';
import { handleError } from '../../../errors/handler.ts';
import { jsonOption, resolveJsonMode } from '../../../helpers/flags.ts';
import { validateId } from '../../../helpers/validate.ts';
import { printJson, printResource } from '../../../output/formatter.ts';
import { startSpinner, stopSpinner } from '../../../output/spinner.ts';

function destinationFields(item: Record<string, unknown>): Record<string, unknown> {
  return {
    ID: item['id'],
    'Service Type': item['service_type'],
    'Service ID': item['service_id'],
    URL: item['url'],
    Weight: item['weight'],
    Latitude: item['latitude'],
    Longitude: item['longitude'],
    Enabled: item['is_enabled'],
    Backup: item['is_backup'],
  };
}

export const destinationsGetCommand = new Command('get')
  .description('Get load balancer destination details')
  .argument('<lb-id>', 'Load balancer ID')
  .argument('<destination-id>', 'Destination ID')
  .addOption(jsonOption())
  .action(async (lbId: string, destinationId: string, opts: Record<string, unknown>) => {
    const client = createClient({ apiUrl: opts['apiUrl'] as string | undefined });
    const json = resolveJsonMode(opts);
    try {
      validateId(lbId, 'lb-id');
      validateId(destinationId, 'destination-id');
      if (!json) startSpinner('Fetching...');
      const result = await client.get<Record<string, unknown>>(
        `/load-balancers/${lbId}/destinations/${destinationId}`,
      );
      stopSpinner();
      if (json) {
        printJson(result);
      } else {
        printResource(destinationFields(result));
      }
    } catch (error) {
      stopSpinner();
      handleError(error, json);
    }
  });
