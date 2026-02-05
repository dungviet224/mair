
import fs from 'fs';
import path from 'path';

const configPath = path.resolve('storage/config.json');

const defaults = {
    ram: '1G',
    autoStart: false,
    jarName: 'server.jar',
    serverType: 'paper',
    ipv6: {
        enabled: false,
        address: ''
    },
    commandPresets: [
        { name: 'Give Diamond', cmd: 'give {player} minecraft:diamond 3' },
        { name: 'Heal', cmd: 'effect give {player} minecraft:instant_health 1 1 true' },
        { name: 'Teleport to Spawn', cmd: 'tp {player} 0 64 0' }
    ]
};

export const getConfig = () => {
    if (!fs.existsSync(configPath)) {
        return defaults;
    }
    try {
        const data = fs.readFileSync(configPath, 'utf8');
        return { ...defaults, ...JSON.parse(data) };
    } catch (e) {
        return defaults;
    }
};

export const saveConfig = (newConfig) => {
    const current = getConfig();
    const updated = { ...current, ...newConfig };
    fs.writeFileSync(configPath, JSON.stringify(updated, null, 2));
    return updated;
};
