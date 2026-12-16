/* ==========================================================================
   SSK Labs — Structured Diagnostic Logger
   Follows structured JSONL logging conventions for client-side telemetry.
   ========================================================================== */

(function (global) {
  'use strict';

  const MAX_ENTRIES = 250;
  let storageKey = null;
  const memoryBuffer = [];

  function record(level, moduleName, message, meta) {
    const entry = {
      ts: new Date().toISOString(),
      level,
      module: moduleName,
      msg: message,
      meta: meta !== undefined ? meta : null
    };

    memoryBuffer.push(entry);
    if (memoryBuffer.length > MAX_ENTRIES) {
      memoryBuffer.shift();
    }

    if (storageKey) {
      try {
        localStorage.setItem(storageKey, memoryBuffer.map(e => JSON.stringify(e)).join('\n'));
      } catch (_) {
        /* Storage quota or privacy mode restriction */
      }
    }

    if (level === 'ERROR') {
      console.error(`[${entry.ts}] [${moduleName}] ${message}`, meta !== undefined ? meta : '');
    } else if (level === 'WARN') {
      console.warn(`[${entry.ts}] [${moduleName}] ${message}`, meta !== undefined ? meta : '');
    }
  }

  const SSKLogger = {
    configure(key) {
      if (!key || typeof key !== 'string') {
        throw new Error('SSKLogger.configure requires a valid storage key.');
      }
      storageKey = key;
    },
    info(moduleName, message, meta) {
      record('INFO', moduleName, message, meta);
    },
    warn(moduleName, message, meta) {
      record('WARN', moduleName, message, meta);
    },
    error(moduleName, message, meta) {
      record('ERROR', moduleName, message, meta);
    },
    exportJsonl() {
      return memoryBuffer.map(e => JSON.stringify(e)).join('\n');
    }
  };

  global.SSKLogger = SSKLogger;
})(window);
