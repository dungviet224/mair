
import express from 'express';
import fs from 'fs';
import path from 'path';

const router = express.Router();
const serverRoot = path.resolve('storage/minecraft_server');

// Helper to ensure path is inside serverRoot (Security)
const normalizeRelativePath = (input = '') => {
    const cleaned = input.replace(/\\/g, '/').replace(/^([A-Za-z]:)?\/+/, '');
    return cleaned;
};

const getSafePath = (reqQueryPath = '') => {
    const safeRel = normalizeRelativePath(reqQueryPath);
    const targetPath = path.resolve(serverRoot, safeRel);
    const relative = path.relative(serverRoot, targetPath);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
        throw new Error('Access denied');
    }
    return targetPath;
};

// List files
router.get('/list', (req, res) => {
    try {
        const dirPath = getSafePath(req.query.path || '');
        if (!fs.existsSync(dirPath)) {
            return res.json([]);
        }

        const files = fs.readdirSync(dirPath).map(f => {
            const fullPath = path.join(dirPath, f);
            const stats = fs.statSync(fullPath);
            return {
                name: f,
                isDirectory: stats.isDirectory(),
                size: stats.size,
                path: path.relative(serverRoot, fullPath)
            };
        });

        // Sort folders first
        files.sort((a, b) => (a.isDirectory === b.isDirectory) ? 0 : a.isDirectory ? -1 : 1);

        res.json(files);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Read file content
router.get('/content', (req, res) => {
    try {
        const filePath = getSafePath(req.query.path);
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
            return res.status(404).json({ error: "File not found" });
        }
        const content = fs.readFileSync(filePath, 'utf8');
        res.json({ content });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Save file content
router.post('/save', (req, res) => {
    try {
        const filePath = getSafePath(req.body.path);
        const { content } = req.body;
        fs.writeFileSync(filePath, content, 'utf8');
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

export default router;
