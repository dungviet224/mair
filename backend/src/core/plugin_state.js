const normalizeName = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

class PluginState {
    constructor() {
        this.loaded = new Map();
        this.errors = new Map();
        this.lastStartTime = 0;
    }

    reset(startTime) {
        this.loaded.clear();
        this.errors.clear();
        this.lastStartTime = startTime || Date.now();
    }

    markLoaded(name) {
        if (!name) return;
        this.loaded.set(normalizeName(name), true);
        this.errors.delete(normalizeName(name));
    }

    markUnloaded(name) {
        if (!name) return;
        this.loaded.set(normalizeName(name), false);
    }

    markError(name, message) {
        if (!name) return;
        const key = normalizeName(name);
        this.errors.set(key, message || 'Unknown error');
    }

    isLoaded(fileBaseName) {
        if (!fileBaseName) return false;
        return this.loaded.get(normalizeName(fileBaseName)) === true;
    }

    getError(fileBaseName) {
        if (!fileBaseName) return '';
        return this.errors.get(normalizeName(fileBaseName)) || '';
    }

    ingestLog(line) {
        if (!line) return;
        const text = line.toString();

        // Common Paper/Spigot format: [PluginName] Enabling PluginName vX
        const bracketMatch = text.match(/\[([^\]]+)\]\s+Enabling\s+/i);
        if (bracketMatch) {
            this.markLoaded(bracketMatch[1]);
            return;
        }

        // Format: Enabling PluginName vX
        const enableMatch = text.match(/Enabling\s+([A-Za-z0-9 _-]+)\s+v/i);
        if (enableMatch) {
            this.markLoaded(enableMatch[1]);
            return;
        }

        // Disabling logs
        const disableBracket = text.match(/\[([^\]]+)\]\s+Disabling\s+/i);
        if (disableBracket) {
            this.markUnloaded(disableBracket[1]);
            return;
        }

        const disableMatch = text.match(/Disabling\s+([A-Za-z0-9 _-]+)\s+v/i);
        if (disableMatch) {
            this.markUnloaded(disableMatch[1]);
            return;
        }

        // Plugin load failures with file path
        const fileFail = text.match(/plugins[\\/](.+?\.jar)/i);
        if (fileFail && /could not load|invalid|error occurred while enabling|failed to load/i.test(text)) {
            const fileName = fileFail[1];
            const base = fileName.replace(/\.jar$/i, '');
            this.markError(base, text.trim().slice(0, 200));
            return;
        }

        // Error occurred while enabling PluginName vX
        const errorEnable = text.match(/Error occurred while enabling\s+([A-Za-z0-9 _-]+)\s+v/i);
        if (errorEnable) {
            this.markError(errorEnable[1], text.trim().slice(0, 200));
            return;
        }

        // Invalid plugin format
        const invalid = text.match(/InvalidPluginException:\s+(.+?)\.jar/i);
        if (invalid) {
            this.markError(invalid[1], text.trim().slice(0, 200));
            return;
        }
    }
}

export const pluginState = new PluginState();
export { normalizeName };
