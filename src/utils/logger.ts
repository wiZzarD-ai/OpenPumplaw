import winston from 'winston';
import path from 'path';
import fs from 'fs';

const logDir = process.env.LOG_DIR || './logs';
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

const { combine, timestamp, printf, colorize, errors } = winston.format;

const consoleFormat = printf(({ level, message, timestamp: ts, stack }) => {
  const base = `${ts} [${level.toUpperCase()}] ${stack || message}`;
  return base;
});

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(errors({ stack: true }), timestamp({ format: 'HH:mm:ss.SSS' })),
  transports: [
    new winston.transports.Console({
      format: combine(colorize(), timestamp({ format: 'HH:mm:ss.SSS' }), consoleFormat),
    }),
    ...(process.env.LOG_TO_FILE === 'true'
      ? [
          new winston.transports.File({
            filename: path.join(logDir, 'openclaw.log'),
            maxsize: 10 * 1024 * 1024,
            maxFiles: 5,
            tailable: true,
          }),
        ]
      : []),
  ],
});
