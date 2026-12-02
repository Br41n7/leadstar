type LogFields = Record<string, unknown>;

function emit(level: string, message: string, fields: LogFields = {}) {
  const line = JSON.stringify({
    level,
    message,
    timestamp: new Date().toISOString(),
    ...fields,
  });
  if (level === "error") console.error(line);
  else console.log(line);
}

export function logInfo(message: string, fields?: LogFields) {
  emit("info", message, fields);
}

export function logWarn(message: string, fields?: LogFields) {
  emit("warn", message, fields);
}

export function logServerError(scope: string, error: unknown, fields?: LogFields) {
  emit("error", "server_error", {
    scope,
    error: error instanceof Error ? error.message : String(error),
    ...fields,
  });
}
