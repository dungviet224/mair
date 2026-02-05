import fs from 'fs';
import path from 'path';

const serverRoot = path.resolve('storage/minecraft_server');
const propertiesPath = path.join(serverRoot, 'server.properties');

const defaults = {
    'motd': 'A Minecraft Server',
    'difficulty': 'normal',
    'gamemode': 'survival',
    'hardcore': 'false',
    'pvp': 'true',
    'max-players': '20',
    'view-distance': '10',
    'simulation-distance': '10',
    'allow-flight': 'false',
    'spawn-protection': '16',
    'white-list': 'false',
    'online-mode': 'true',
    'server-ip': ''
};

const ensureRoot = () => {
    if (!fs.existsSync(serverRoot)) {
        fs.mkdirSync(serverRoot, { recursive: true });
    }
};

const parseProperties = (content) => {
    const out = {};
    content.split('\n').forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const idx = trimmed.indexOf('=');
        if (idx === -1) return;
        const key = trimmed.slice(0, idx).trim();
        const value = trimmed.slice(idx + 1).trim();
        out[key] = value;
    });
    return out;
};

const stringifyProperties = (data) => {
    const lines = [];
    Object.keys(data).forEach((key) => {
        lines.push(`${key}=${data[key]}`);
    });
    return lines.join('\n') + '\n';
};

export const getServerProperties = () => {
    ensureRoot();
    if (!fs.existsSync(propertiesPath)) {
        return { ...defaults };
    }
    try {
        const content = fs.readFileSync(propertiesPath, 'utf8');
        return { ...defaults, ...parseProperties(content) };
    } catch (e) {
        return { ...defaults };
    }
};

export const saveServerProperties = (updates) => {
    ensureRoot();
    const current = getServerProperties();
    const merged = { ...current, ...updates };
    fs.writeFileSync(propertiesPath, stringifyProperties(merged));
    return merged;
};
