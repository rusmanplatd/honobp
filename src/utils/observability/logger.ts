/**
 * Logger Utility
 *
 * Provides structured logging functionality with support for different log levels,
 * colorized output, and metadata enrichment.
 *
 * Enhanced with Loki support for the LGTM stack.
 */

import { env } from "../../config/env";

// Log levels
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  FATAL = 4,
}

// Log level names
const LOG_LEVEL_NAMES = {
  [LogLevel.DEBUG]: "DEBUG",
  [LogLevel.INFO]: "INFO",
  [LogLevel.WARN]: "WARN",
  [LogLevel.ERROR]: "ERROR",
  [LogLevel.FATAL]: "FATAL",
};

// ANSI color codes
const COLORS = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  underscore: "\x1b[4m",
  blink: "\x1b[5m",
  reverse: "\x1b[7m",
  hidden: "\x1b[8m",

  black: "\x1b[30m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",

  bgBlack: "\x1b[40m",
  bgRed: "\x1b[41m",
  bgGreen: "\x1b[42m",
  bgYellow: "\x1b[43m",
  bgBlue: "\x1b[44m",
  bgMagenta: "\x1b[45m",
  bgCyan: "\x1b[46m",
  bgWhite: "\x1b[47m",
};

// Color by log level
const LEVEL_COLORS = {
  [LogLevel.DEBUG]: COLORS.cyan,
  [LogLevel.INFO]: COLORS.green,
  [LogLevel.WARN]: COLORS.yellow,
  [LogLevel.ERROR]: COLORS.red,
  [LogLevel.FATAL]: `${COLORS.bgRed}${COLORS.white}${COLORS.bright}`,
};

// Current log level from environment or default
const currentLogLevel = (() => {
  const level = env.LOG_LEVEL?.toUpperCase();
  switch (level) {
    case "DEBUG":
      return LogLevel.DEBUG;
    case "INFO":
      return LogLevel.INFO;
    case "WARN":
      return LogLevel.WARN;
    case "ERROR":
      return LogLevel.ERROR;
    case "FATAL":
      return LogLevel.FATAL;
    default:
      return env.NODE_ENV === "production" ? LogLevel.INFO : LogLevel.DEBUG;
  }
})();

// Should we use colors?
const useColors = env.NODE_ENV !== "production" && env.LOG_COLORS !== "false";

// Check if we should send logs to Loki
const useLoki = !!env.LOKI_URL;

/**
 * Send logs to Loki
 */
async function sendToLoki(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>,
): Promise<void> {
  if (!useLoki || !env.LOKI_URL) return;

  try {
    const timestamp = Date.now() * 1000000; // Nanoseconds
    const levelName = LOG_LEVEL_NAMES[level];

    // Prepare labels
    const labels = {
      level: levelName,
      app: env.APP_NAME,
      env: env.NODE_ENV,
      job: "honobp",
      ...(meta?.traceID ? { traceID: String(meta.traceID) } : {}),
    };

    // Convert labels to Loki format
    const labelString = Object.entries(labels)
      .map(([key, value]) => `${key}="${String(value).replace(/"/g, '\\"')}"`)
      .join(",");

    // Prepare the log entry
    const entry = {
      streams: [
        {
          stream: labels,
          values: [
            [
              `${timestamp}`,
              JSON.stringify({
                message,
                ...(meta || {}),
              }),
            ],
          ],
        },
      ],
    };

    // Send to Loki
    await fetch(`${env.LOKI_URL}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(entry),
    });
  } catch (error) {
    // Don't use the logger here to avoid infinite recursion
    console.error("Failed to send log to Loki", error);
  }
}

/**
 * Format a log message
 */
function formatLogMessage(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>,
): string {
  const timestamp = new Date().toISOString();
  const levelName = LOG_LEVEL_NAMES[level];

  // Format the log message
  let formattedMessage = `[${timestamp}] [${levelName}] ${message}`;

  // Add metadata if provided
  if (meta && Object.keys(meta).length > 0) {
    try {
      formattedMessage += ` ${JSON.stringify(meta)}`;
    } catch (error) {
      formattedMessage += " [Error serializing metadata]";
    }
  }

  // Add colors in development
  if (useColors) {
    const color = LEVEL_COLORS[level] || "";
    formattedMessage = `${color}${formattedMessage}${COLORS.reset}`;
  }

  return formattedMessage;
}

/**
 * Log a message if the current log level allows it
 */
function log(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>,
): void {
  // Skip if log level is too low
  if (level < currentLogLevel) {
    return;
  }

  const formattedMessage = formatLogMessage(level, message, meta);

  // Log to appropriate console method
  switch (level) {
    case LogLevel.DEBUG:
      console.debug(formattedMessage);
      break;
    case LogLevel.INFO:
      console.info(formattedMessage);
      break;
    case LogLevel.WARN:
      console.warn(formattedMessage);
      break;
    case LogLevel.ERROR:
    case LogLevel.FATAL:
      console.error(formattedMessage);
      break;
    default:
      console.log(formattedMessage);
  }

  // Send to Loki if configured
  if (useLoki) {
    sendToLoki(level, message, meta).catch(() => {});
  }
}

// Base logger interface
interface BaseLogger {
  debug: (message: string, meta?: Record<string, unknown>) => void;
  info: (message: string, meta?: Record<string, unknown>) => void;
  warn: (message: string, meta?: Record<string, unknown>) => void;
  error: (message: string, meta?: Record<string, unknown>) => void;
  fatal: (message: string, meta?: Record<string, unknown>) => void;
}

// Extended logger interface with context
interface ContextLogger extends BaseLogger {
  withContext: (context: Record<string, unknown>) => BaseLogger;
}

// Create the base logger
const baseLogger: BaseLogger = {
  debug: (message: string, meta?: Record<string, unknown>) =>
    log(LogLevel.DEBUG, message, meta),
  info: (message: string, meta?: Record<string, unknown>) =>
    log(LogLevel.INFO, message, meta),
  warn: (message: string, meta?: Record<string, unknown>) =>
    log(LogLevel.WARN, message, meta),
  error: (message: string, meta?: Record<string, unknown>) =>
    log(LogLevel.ERROR, message, meta),
  fatal: (message: string, meta?: Record<string, unknown>) =>
    log(LogLevel.FATAL, message, meta),
};

// Extended logger with context support
export const logger: ContextLogger = {
  ...baseLogger,

  // Create a logger with context
  withContext: (context: Record<string, unknown>) => ({
    debug: (message: string, meta?: Record<string, unknown>) =>
      log(LogLevel.DEBUG, message, { ...meta, ...context }),
    info: (message: string, meta?: Record<string, unknown>) =>
      log(LogLevel.INFO, message, { ...meta, ...context }),
    warn: (message: string, meta?: Record<string, unknown>) =>
      log(LogLevel.WARN, message, { ...meta, ...context }),
    error: (message: string, meta?: Record<string, unknown>) =>
      log(LogLevel.ERROR, message, { ...meta, ...context }),
    fatal: (message: string, meta?: Record<string, unknown>) =>
      log(LogLevel.FATAL, message, { ...meta, ...context }),
  }),
};

// Backwards compatibility
export const withRequestId = (requestId: string) =>
  logger.withContext({ requestId });

export default logger;
