
/**
 * Download Manager - Uses Python script for robust file downloads
 * Falls back to axios if Python is not available
 * Handles Windows EPERM issues with proper cleanup
 */

import { spawn, execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import axios from 'axios';
import { fileURLToPath } from 'url';

// Get absolute path to scripts relative to this module
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = path.resolve(__dirname, '../../scripts/downloader.py');

const resolvePython = async () => {
    const candidates = process.platform === 'win32' ? ['python'] : ['python3', 'python'];
    for (const cmd of candidates) {
        const ok = await new Promise((resolve) => {
            const proc = spawn(cmd, ['--version'], { windowsHide: true });
            proc.on('close', (code) => resolve(code === 0));
            proc.on('error', () => resolve(false));
        });
        if (ok) return cmd;
    }
    return null;
};

/**
 * Check if Python is available
 */
export const checkPython = async () => {
    const cmd = await resolvePython();
    return !!cmd;
};

/**
 * Force delete a directory on Windows (handles locked files)
 */
const forceDeleteDir = async (dirPath) => {
    if (!fs.existsSync(dirPath)) return;

    try {
        fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 1000 });
    } catch (e) {
        // Try using rd command on Windows
        try {
            execSync(`rd /s /q "${dirPath}"`, { windowsHide: true, timeout: 30000 });
        } catch (e2) {
            console.warn('[Downloader] Could not delete directory:', dirPath);
        }
    }
};

/**
 * Recursively copy directory (safer than rename on Windows)
 */
const copyDirRecursive = (src, dest) => {
    fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });

    for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);

        if (entry.isDirectory()) {
            copyDirRecursive(srcPath, destPath);
        } else {
            fs.copyFileSync(srcPath, destPath);
        }
    }
};

/**
 * Download file using Python script (preferred)
 */
export const downloadWithPython = (url, destPath, options = {}, pythonCmd = 'python') => {
    return new Promise((resolve, reject) => {
        const args = [SCRIPT_PATH, url, destPath];

        if (options.extract) {
            args.push('--extract');
        }
        if (options.extractTo) {
            args.push('--extract-to', options.extractTo);
        }

        console.log('[Downloader] Starting Python download:', url);

        const proc = spawn(pythonCmd, args, {
            windowsHide: true,
            cwd: path.dirname(SCRIPT_PATH)
        });

        let lastStatus = null;

        proc.stdout.on('data', (data) => {
            const lines = data.toString().split('\n').filter(l => l.trim());

            for (const line of lines) {
                try {
                    const json = JSON.parse(line);
                    lastStatus = json;
                    console.log('[Downloader]', json.status, json.percent ? `${json.percent}%` : '', json.message || '');

                    if (options.onProgress) {
                        options.onProgress(json.status, json);
                    }

                    if (json.status === 'error') {
                        reject(new Error(json.message));
                    }
                } catch (e) {
                    console.log('[Downloader]', line);
                }
            }
        });

        proc.stderr.on('data', (data) => {
            console.error('[Downloader Error]', data.toString());
        });

        proc.on('close', (code) => {
            if (code === 0) {
                resolve(lastStatus);
            } else {
                reject(new Error(lastStatus?.message || `Download failed with code ${code}`));
            }
        });

        proc.on('error', (err) => {
            reject(err);
        });
    });
};

/**
 * Download file using axios (fallback)
 */
export const downloadWithAxios = async (url, destPath, options = {}) => {
    console.log('[Downloader] Using axios fallback for:', url);

    const dir = path.dirname(destPath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    // Get file size
    let totalSize = 0;
    try {
        const head = await axios.head(url, { timeout: 10000 });
        totalSize = parseInt(head.headers['content-length'] || '0');
        console.log('[Downloader] File size:', totalSize, 'bytes');
    } catch (e) {
        console.log('[Downloader] Could not get file size');
    }

    const writer = fs.createWriteStream(destPath);
    const response = await axios({
        url,
        method: 'GET',
        responseType: 'stream',
        timeout: 300000,
        maxRedirects: 5
    });

    let downloaded = 0;
    let lastLogTime = 0;

    response.data.on('data', (chunk) => {
        downloaded += chunk.length;
        const now = Date.now();

        if (now - lastLogTime > 2000) { // Log every 2 seconds
            const mb = (downloaded / 1024 / 1024).toFixed(1);
            const percent = totalSize > 0 ? Math.round((downloaded / totalSize) * 100) : 0;
            console.log(`[Downloader] Progress: ${mb}MB (${percent}%)`);
            lastLogTime = now;
        }

        if (options.onProgress && totalSize > 0) {
            const percent = Math.round((downloaded / totalSize) * 100);
            options.onProgress('progress', {
                percent,
                downloaded,
                total: totalSize
            });
        }
    });

    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
    });

    console.log('[Downloader] Download complete:', destPath);

    // Handle extraction if needed
    if (options.extract && destPath.endsWith('.zip')) {
        await extractZip(destPath, options.extractTo);
    }

    return { status: 'complete', path: destPath, size: downloaded };
};

/**
 * Extract ZIP file using PowerShell with proper cleanup
 */
const extractZip = async (zipPath, extractTo) => {
    console.log('[Downloader] Extracting:', zipPath);

    const destDir = extractTo || zipPath.replace('.zip', '');
    const tempDir = `${destDir}_tmp_${Date.now()}`;

    // Remove any existing temp/dest directories
    await forceDeleteDir(destDir);
    await forceDeleteDir(tempDir);

    // Extract to temp
    console.log('[Downloader] Extracting to temp:', tempDir);
    const extractCmd = `Expand-Archive -Path "${zipPath}" -DestinationPath "${tempDir}" -Force`;

    await new Promise((resolve, reject) => {
        const ps = spawn('powershell', ['-Command', extractCmd], { windowsHide: true });
        ps.on('close', (code) => code === 0 ? resolve() : reject(new Error('Extract failed with code ' + code)));
        ps.on('error', reject);
    });

    // Find root folder
    const contents = fs.readdirSync(tempDir);
    console.log('[Downloader] Extracted contents:', contents);

    const rootFolder = contents.find(f => {
        const fullPath = path.join(tempDir, f);
        return fs.statSync(fullPath).isDirectory() && (f.includes('jdk') || f.includes('jre'));
    });

    const sourceDir = rootFolder ? path.join(tempDir, rootFolder) : tempDir;
    console.log('[Downloader] Source directory:', sourceDir);

    // Copy to final location (safer than rename on Windows)
    console.log('[Downloader] Copying to:', destDir);
    copyDirRecursive(sourceDir, destDir);

    // Cleanup temp
    console.log('[Downloader] Cleaning up temp files...');
    await forceDeleteDir(tempDir);

    // Remove ZIP
    try {
        fs.unlinkSync(zipPath);
        console.log('[Downloader] Removed ZIP file');
    } catch (e) {
        console.warn('[Downloader] Could not remove ZIP:', e.message);
    }

    console.log('[Downloader] Extraction complete');
};

/**
 * Main download function - tries Python first, falls back to axios
 */
export const download = async (url, destPath, options = {}) => {
    const pythonCmd = await resolvePython();

    console.log('[Downloader] Python available:', !!pythonCmd, pythonCmd ? `(${pythonCmd})` : '');
    console.log('[Downloader] Script exists:', fs.existsSync(SCRIPT_PATH));

    if (pythonCmd && fs.existsSync(SCRIPT_PATH)) {
        try {
            return await downloadWithPython(url, destPath, options, pythonCmd);
        } catch (e) {
            console.warn('[Downloader] Python download failed, falling back to axios:', e.message);
        }
    }

    return await downloadWithAxios(url, destPath, options);
};

export default {
    download,
    downloadWithPython,
    downloadWithAxios,
    checkPython
};
