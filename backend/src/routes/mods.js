
import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import axios from 'axios';
import { getConfig } from '../core/config_manager.js';
import { processManager } from '../core/process_manager.js';
import { pluginState } from '../core/plugin_state.js';
import { getModMetadata, setModMetadata } from '../core/mod_metadata.js';
import archiver from 'archiver';

const router = express.Router();
const serverRoot = path.resolve('storage/minecraft_server');
const modsRoot = path.join(serverRoot, 'mods');
const pluginsRoot = path.join(serverRoot, 'plugins');

const sanitizeFilename = (name) => path.basename(name || '').replace(/[\\/:*?"<>|]/g, '_');
const assertSafeName = (name) => {
    const safe = sanitizeFilename(name);
    if (!safe || safe !== name) {
        throw new Error('Invalid file name');
    }
    return safe;
};

const ensureDir = (dir) => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
};

const getTargetDir = (target) => {
    if (target === 'plugins') return pluginsRoot;
    return modsRoot;
};

ensureDir(modsRoot);
ensureDir(pluginsRoot);

// Multer setup
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const target = req.query.target === 'plugins' ? 'plugins' : 'mods';
        const dir = getTargetDir(target);
        ensureDir(dir);
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const safeName = sanitizeFilename(file.originalname);
        if (!safeName) return cb(new Error('Invalid file name'));
        cb(null, safeName);
    }
});
const upload = multer({ storage });

// List Mods
router.get('/', (req, res) => {
    try {
        const target = req.query.target === 'plugins' ? 'plugins' : 'mods';
        const dir = getTargetDir(target);
        ensureDir(dir);
        const config = getConfig();
        const serverType = config.serverType || 'paper';
        const serverRunning = processManager.getStatus() === 'running';
        const startTime = processManager.getStartTime() || 0;
        const pluginCompatible = ['paper', 'spigot', 'purpur', 'pufferfish', 'bukkit', 'velocity'].includes(serverType);
        const modCompatible = ['fabric', 'forge', 'quilt', 'neoforge'].includes(serverType);
        const meta = getModMetadata();

        const getCompatibility = () => {
            if (target === 'plugins' && !pluginCompatible) return { status: 'incompatible', label: 'Incompatible', detail: `Server type: ${serverType}` };
            if (target === 'mods' && !modCompatible) return { status: 'incompatible', label: 'Incompatible', detail: `Server type: ${serverType}` };
            return null;
        };

        const compatibility = getCompatibility();
        const files = fs.readdirSync(dir).map(f => {
            const full = path.join(dir, f);
            const stats = fs.statSync(full);
            const lower = f.toLowerCase();
            const baseName = f.replace(/\.jar$/i, '').replace(/\.disabled$/i, '');
            const errorMsg = pluginState.getError(baseName);
            let status = 'unknown';
            let label = 'Unknown';
            let detail = '';
            let enabled = false;

            if (lower.endsWith('.disabled')) {
                status = 'disabled';
                label = 'Disabled';
                detail = 'Rename to .jar to enable';
                enabled = false;
            } else if (lower.endsWith('.jar')) {
                enabled = true;
                if (compatibility) {
                    status = compatibility.status;
                    label = compatibility.label;
                    detail = compatibility.detail;
                } else if (serverRunning) {
                    if (errorMsg) {
                        status = 'error';
                        label = 'Error';
                        detail = 'See log for details';
                    } else if (pluginState.isLoaded(baseName)) {
                        status = 'active';
                        label = 'Loaded';
                        detail = 'Detected in server log';
                    } else if (stats.mtimeMs > startTime) {
                        status = 'pending_restart';
                        label = 'Pending Restart';
                        detail = 'Restart required to load';
                    } else {
                        status = 'not_loaded';
                        label = 'Not Loaded';
                        detail = 'Check console for errors';
                    }
                } else {
                    status = 'ready';
                    label = 'Ready';
                    detail = 'Will load on next start';
                }
            } else {
                status = 'unsupported';
                label = 'Unsupported';
                detail = 'Not a .jar file';
            }

            if (stats.size === 0) {
                status = 'invalid';
                label = 'Invalid';
                detail = 'File is empty';
            }

            return {
                name: f,
                enabled,
                status,
                statusLabel: label,
                detail,
                size: stats.size,
                error: errorMsg,
                sourceUrl: meta[f]?.sourceUrl || '',
                source: meta[f]?.source || ''
            };
        });
        res.json(files);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Upload Mod
router.post('/upload', upload.single('mod'), (req, res) => {
    res.json({ success: true, file: req.file });
});

// Toggle Mod (Rename)
router.post('/toggle', (req, res) => {
    const { name } = req.body;
    const target = req.query.target === 'plugins' ? 'plugins' : 'mods';
    const dir = getTargetDir(target);
    let safeName;
    try {
        safeName = assertSafeName(name);
    } catch (e) {
        return res.status(400).json({ error: e.message });
    }
    const oldPath = path.join(dir, safeName);

    if (!fs.existsSync(oldPath)) return res.status(404).json({ error: "Mod not found" });

    let newName;
    if (safeName.endsWith('.jar')) {
        newName = safeName + '.disabled';
    } else if (safeName.endsWith('.disabled')) {
        newName = safeName.replace('.disabled', '');
    } else {
        return res.status(400).json({ error: "Unknown file type" });
    }

    const newPath = path.join(dir, newName);
    fs.renameSync(oldPath, newPath);
    res.json({ success: true, newName });
});

// Delete Mod
router.post('/delete', (req, res) => {
    const { name } = req.body;
    const target = req.query.target === 'plugins' ? 'plugins' : 'mods';
    const dir = getTargetDir(target);
    let safeName;
    try {
        safeName = assertSafeName(name);
    } catch (e) {
        return res.status(400).json({ error: e.message });
    }
    const filePath = path.join(dir, safeName);
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
    res.json({ success: true });
});

// ==================== MODRINTH MARKET ====================

const MODRINTH_API = 'https://api.modrinth.com/v2';
const USER_AGENT = 'minereal/1.0 (local)';

const getServerVersion = (provided) => {
    if (provided) return provided;
    const cfg = getConfig();
    return cfg.version || '';
};

const buildFacets = (type, loaders, gameVersion) => {
    const facets = [];
    if (type === 'plugin') {
        facets.push([`project_type:plugin`]);
        if (loaders && loaders.length > 0) {
            facets.push(loaders.map(l => `categories:${l}`));
        }
    } else {
        facets.push([`project_type:mod`]);
        if (loaders && loaders.length > 0) {
            facets.push(loaders.map(l => `categories:${l}`));
        }
    }
    if (gameVersion) {
        facets.push([`versions:${gameVersion}`]);
    }
    return facets;
};

router.get('/market/search', async (req, res) => {
    try {
        const query = req.query.q || '';
        const type = req.query.type === 'plugin' ? 'plugin' : 'mod';
        const loaders = (req.query.loaders || '').split(',').map(s => s.trim()).filter(Boolean);
        const limit = Math.min(parseInt(req.query.limit || '20', 10), 50);
        const gameVersion = getServerVersion(req.query.gameVersion);
        const facets = buildFacets(type, loaders, gameVersion);
        const index = req.query.index || 'relevance';

        const url = `${MODRINTH_API}/search`;
        const response = await axios.get(url, {
            params: {
                query,
                limit,
                facets: JSON.stringify(facets),
                index
            },
            headers: {
                'User-Agent': USER_AGENT
            }
        });
        res.json(response.data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/market/discover', async (req, res) => {
    try {
        const type = req.query.type === 'plugin' ? 'plugin' : 'mod';
        const loaders = (req.query.loaders || '').split(',').map(s => s.trim()).filter(Boolean);
        const limit = Math.min(parseInt(req.query.limit || '20', 10), 50);
        const gameVersion = getServerVersion(req.query.gameVersion);
        const facets = buildFacets(type, loaders, gameVersion);
        const index = req.query.index || 'downloads';

        const url = `${MODRINTH_API}/search`;
        const response = await axios.get(url, {
            params: {
                query: '',
                limit,
                facets: JSON.stringify(facets),
                index
            },
            headers: { 'User-Agent': USER_AGENT }
        });
        res.json(response.data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/market/project/:id', async (req, res) => {
    try {
        const response = await axios.get(`${MODRINTH_API}/project/${req.params.id}`, {
            headers: { 'User-Agent': USER_AGENT }
        });
        res.json(response.data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/market/project/:id/versions', async (req, res) => {
    try {
        const loaders = (req.query.loaders || '').split(',').map(s => s.trim()).filter(Boolean);
        const gameVersion = getServerVersion(req.query.gameVersion);
        const response = await axios.get(`${MODRINTH_API}/project/${req.params.id}/version`, {
            params: {
                loaders: loaders.length ? JSON.stringify(loaders) : undefined,
                game_versions: gameVersion ? JSON.stringify([gameVersion]) : undefined,
                include_changelog: false
            },
            headers: { 'User-Agent': USER_AGENT }
        });
        res.json(response.data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

const sanitizeFileName = (name) => name.replace(/[\\/:*?"<>|]/g, '_');

const resolveUniqueName = (dir, fileName) => {
    const base = path.parse(fileName).name;
    const ext = path.parse(fileName).ext || '.jar';
    let candidate = `${base}${ext}`;
    let i = 1;
    while (fs.existsSync(path.join(dir, candidate))) {
        candidate = `${base} (${i})${ext}`;
        i += 1;
    }
    return candidate;
};

router.post('/market/install', async (req, res) => {
    try {
        const { projectId, projectSlug, versionId, target, loaders, gameVersion } = req.body || {};
        let resolvedProjectId = projectId;
        if (!resolvedProjectId && projectSlug) {
            const p = await axios.get(`${MODRINTH_API}/project/${projectSlug}`, {
                headers: { 'User-Agent': USER_AGENT }
            });
            resolvedProjectId = p.data?.id;
        }
        if (!resolvedProjectId) return res.status(400).json({ error: 'projectId or projectSlug required' });
        const dest = getTargetDir(target === 'plugins' ? 'plugins' : 'mods');
        ensureDir(dest);

        let versionData = null;
        if (versionId) {
            const v = await axios.get(`${MODRINTH_API}/version/${versionId}`, {
                headers: { 'User-Agent': USER_AGENT }
            });
            versionData = v.data;
        } else {
            const loaderList = Array.isArray(loaders) ? loaders : [];
            const serverVersion = getServerVersion(gameVersion);
            const versions = await axios.get(`${MODRINTH_API}/project/${resolvedProjectId}/version`, {
                params: {
                    loaders: loaderList.length ? JSON.stringify(loaderList) : undefined,
                    game_versions: serverVersion ? JSON.stringify([serverVersion]) : undefined,
                    include_changelog: false
                },
                headers: { 'User-Agent': USER_AGENT }
            });
            versionData = versions.data?.[0];
        }

        if (!versionData || !versionData.files || versionData.files.length === 0) {
            return res.status(404).json({ error: 'No downloadable file found' });
        }

        const file = versionData.files.find(f => f.primary) || versionData.files[0];
        const fileName = resolveUniqueName(dest, sanitizeFileName(file.filename || `${resolvedProjectId}.jar`));
        const filePath = path.join(dest, fileName);

        const download = await axios.get(file.url, {
            responseType: 'stream',
            headers: { 'User-Agent': USER_AGENT }
        });

        await new Promise((resolve, reject) => {
            const stream = fs.createWriteStream(filePath);
            download.data.pipe(stream);
            stream.on('finish', resolve);
            stream.on('error', reject);
        });

        setModMetadata(fileName, {
            source: 'modrinth',
            sourceUrl: file.url,
            projectId: resolvedProjectId,
            projectSlug: projectSlug || '',
            target: target === 'plugins' ? 'plugins' : 'mods'
        });

        res.json({ success: true, file: fileName });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Copyable download links for client
router.get('/links', (req, res) => {
    try {
        const target = req.query.target === 'plugins' ? 'plugins' : 'mods';
        const includeDisabled = req.query.includeDisabled === 'true';
        const dir = getTargetDir(target);
        ensureDir(dir);
        const meta = getModMetadata();
        const entries = fs.readdirSync(dir).map(f => {
            const lower = f.toLowerCase();
            const enabled = lower.endsWith('.jar');
            if (!includeDisabled && !enabled) return null;
            const info = meta[f];
            return {
                name: f,
                enabled,
                source: info?.source || '',
                url: info?.sourceUrl || ''
            };
        }).filter(Boolean);

        const urls = entries.map(e => e.url).filter(Boolean);
        res.json({ entries, urls });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Download bundle zip for client mods/plugins
router.get('/bundle', (req, res) => {
    try {
        const target = req.query.target === 'plugins' ? 'plugins' : 'mods';
        const includeDisabled = req.query.includeDisabled === 'true';
        const dir = getTargetDir(target);
        ensureDir(dir);
        const meta = getModMetadata();

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${target}-bundle.zip"`);

        const archive = archiver('zip', { zlib: { level: 9 } });
        archive.on('error', (err) => res.status(500).send({ error: err.message }));
        archive.pipe(res);

        const urls = [];
        fs.readdirSync(dir).forEach((f) => {
            const lower = f.toLowerCase();
            const enabled = lower.endsWith('.jar');
            if (!includeDisabled && !enabled) return;
            const full = path.join(dir, f);
            if (fs.statSync(full).isFile()) {
                archive.file(full, { name: f });
                const url = meta[f]?.sourceUrl;
                if (url) urls.push(url);
            }
        });

        if (urls.length > 0) {
            archive.append(urls.join('\n') + '\n', { name: 'download-links.txt' });
        }

        archive.finalize();
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

export default router;
