const contentfulExport = require('contentful-export');
const fs = require('fs');
const cron = require('node-cron');
require('dotenv').config();

const spaceId = process.env.CONTENTFUL_SPACE_ID;
const managementToken = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
const environmentId = process.env.CONTENTFUL_ENVIRONMENT || 'master';

if (!spaceId || !managementToken) {
  console.error('Error: CONTENTFUL_SPACE_ID and CONTENTFUL_MANAGEMENT_TOKEN must be provided.');
  process.exit(1);
}

const runBackup = async () => {
  const timestamp = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
  const options = {
    spaceId: spaceId,
    managementToken: managementToken,
    environmentId: environmentId,
    contentFile: `contentful-backup-${timestamp}.json`,
    exportDir: './backups',
    saveFile: true,
  };

  // Ensure backup directory exists
  if (!fs.existsSync(options.exportDir)) {
    fs.mkdirSync(options.exportDir, { recursive: true });
  }

  console.log(
    `[${new Date().toISOString()}] Starting Contentful export for space ${spaceId} (env: ${environmentId})...`,
  );

  try {
    await contentfulExport(options);
    console.log(`Backup created successfully: ${options.exportDir}/${options.contentFile}`);
  } catch (err) {
    console.error('Error creating backup:', err);
    // In manual mode we might want to exit, but let the caller handle it or jsut log it.
    if (!args.includes('--schedule')) {
      process.exit(1);
    }
  }
};

// Check for arguments
const args = process.argv.slice(2);
const scheduleFlagIndex = args.indexOf('--schedule');

if (scheduleFlagIndex !== -1) {
  // Scheduled mode
  // Default: Daily at midnight (0 0 * * *) which is every 24 hours
  let cronExpression = '0 0 * * *';

  const potentialCron = args[scheduleFlagIndex + 1];
  if (potentialCron && !potentialCron.startsWith('--')) {
    if (cron.validate(potentialCron)) {
      cronExpression = potentialCron;
    } else {
      console.warn(
        `Invalid cron expression provided: "${potentialCron}". Using default "${cronExpression}".`,
      );
    }
  }

  console.log(`Starting scheduled backup mode.`);
  console.log(`Schedule: ${cronExpression}`);

  cron.schedule(cronExpression, () => {
    runBackup();
  });

  console.log('Backup scheduler is running. Press Ctrl+C to stop.');
} else {
  // Manual mode
  runBackup();
}
