/**
 * Minimal structured logger. Never pass secrets, tokens, passwords or raw
 * request bodies containing personal data to this logger.
 */

type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const MIN_LEVEL: LogLevel = process.env.NODE_ENV === "production" ? "info" : "debug";

function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[MIN_LEVEL];
}

function write(level: LogLevel, message: string, meta?: unknown): void {
  if (!shouldLog(level)) return;

  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...(meta === undefined ? {} : { meta }),
  };

  const line = JSON.stringify(entry);
  switch (level) {
    case "debug":
    case "info":
      console.log(line);
      break;
    case "warn":
      console.warn(line);
      break;
    case "error":
      console.error(line);
      break;
  }
}

export const logger = {
  debug(message: string, meta?: unknown) {
    write("debug", message, meta);
  },
  info(message: string, meta?: unknown) {
    write("info", message, meta);
  },
  warn(message: string, meta?: unknown) {
    write("warn", message, meta);
  },
  error(message: string, errorOrMeta?: unknown, meta?: unknown) {
    const errorMeta =
      errorOrMeta instanceof Error
        ? { name: errorOrMeta.name, message: errorOrMeta.message, stack: errorOrMeta.stack }
        : errorOrMeta;
    write("error", message, meta === undefined ? errorMeta : { error: errorMeta, ...meta });
  },
};
