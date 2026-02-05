import fs from 'fs';
import path from 'path';

const metaPath = path.resolve('storage/mod_metadata.json');

const readMeta = () => {
    if (!fs.existsSync(metaPath)) return {};
    try {
        return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch (e) {
        return {};
    }
};

const writeMeta = (data) => {
    fs.writeFileSync(metaPath, JSON.stringify(data, null, 2));
};

export const getModMetadata = () => readMeta();

export const setModMetadata = (fileName, meta) => {
    if (!fileName) return;
    const data = readMeta();
    data[fileName] = {
        ...data[fileName],
        ...meta
    };
    writeMeta(data);
};
