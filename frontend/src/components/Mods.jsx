
import React, { useState, useEffect, useCallback } from 'react';
import {
    Package,
    Upload,
    Trash2,
    Power,
    PowerOff,
    RefreshCw,
    Search,
    Store,
    Download,
    ExternalLink,
    Info
} from 'lucide-react';
import { apiFetch, apiUrl } from '../lib/api';

const Mods = () => {
    const [mods, setMods] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [dragOver, setDragOver] = useState(false);
    const [view, setView] = useState('local');
    const [localTarget, setLocalTarget] = useState('plugins');

    const [marketQuery, setMarketQuery] = useState('');
    const [marketType, setMarketType] = useState('plugins');
    const [marketLoader, setMarketLoader] = useState('');
    const [marketLoading, setMarketLoading] = useState(false);
    const [marketResults, setMarketResults] = useState([]);
    const [marketError, setMarketError] = useState('');
    const [installingId, setInstallingId] = useState('');
    const [marketTab, setMarketTab] = useState('top');
    const [serverVersion, setServerVersion] = useState('');
    const [serverType, setServerType] = useState('');
    const [detailProject, setDetailProject] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailVersions, setDetailVersions] = useState([]);
    const [detailVersionsLoading, setDetailVersionsLoading] = useState(false);
    const [bundleInstalling, setBundleInstalling] = useState(false);
    const [bundleProgress, setBundleProgress] = useState({ current: 0, total: 0, name: '' });
    const [bundleLog, setBundleLog] = useState([]);
    const [restartPending, setRestartPending] = useState(false);
    const [restartLoading, setRestartLoading] = useState(false);
    const [logModalOpen, setLogModalOpen] = useState(false);
    const [logModalTitle, setLogModalTitle] = useState('');
    const [logLines, setLogLines] = useState([]);
    const [logLoading, setLogLoading] = useState(false);

    const buildQuery = (params) => {
        const q = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value === undefined || value === null || value === '') return;
            q.set(key, value);
        });
        const str = q.toString();
        return str ? `?${str}` : '';
    };

    const fetchMods = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiFetch(`/api/mods?target=${localTarget}`);
            const data = await res.json();
            setMods(data);
        } catch (e) {
            console.error('Failed to fetch mods:', e);
        }
        setLoading(false);
    }, [localTarget]);

    useEffect(() => {
        if (view === 'local') fetchMods();
    }, [fetchMods, view]);

    useEffect(() => {
        const hasPending = mods.some(m => m.status === 'pending_restart');
        setRestartPending(hasPending);
    }, [mods]);

    useEffect(() => {
        if (view === 'market' && marketResults.length === 0 && !marketLoading) {
            runMarketDiscover('top');
        }
    }, [view, marketResults.length, marketLoading]);

    useEffect(() => {
        apiFetch('/api/settings')
            .then(res => res.json())
            .then(cfg => {
                setServerVersion(cfg.version || '');
                setServerType(cfg.serverType || 'paper');
            })
            .catch(() => { });
    }, []);

    const handleToggle = async (name) => {
        await apiFetch(`/api/mods/toggle?target=${localTarget}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
        });
        fetchMods();
    };

    const handleDelete = async (name) => {
        if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
        await apiFetch(`/api/mods/delete?target=${localTarget}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
        });
        fetchMods();
    };

    const handleUpload = async (files) => {
        if (!files || files.length === 0) return;

        setUploading(true);

        for (const file of files) {
            if (!file.name.endsWith('.jar')) {
                alert(`${file.name} is not a JAR file`);
                continue;
            }

            const formData = new FormData();
            formData.append('mod', file);

            await apiFetch(`/api/mods/upload?target=${localTarget}`, {
                method: 'POST',
                body: formData
            });
        }

        setUploading(false);
        fetchMods();
    };

    const handleFileInput = (e) => {
        handleUpload(Array.from(e.target.files));
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        handleUpload(Array.from(e.dataTransfer.files));
    };

    const filteredMods = mods.filter(m =>
        m.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const enabledCount = mods.filter(m => m.enabled).length;
    const disabledCount = mods.filter(m => !m.enabled).length;

    const runMarketSearch = async () => {
        setMarketLoading(true);
        setMarketError('');
        try {
            const type = marketType === 'plugins' ? 'plugin' : 'mod';
            const query = buildQuery({
                q: marketQuery,
                type,
                limit: '24',
                loaders: marketLoader,
                gameVersion: serverVersion
            });
            const res = await apiFetch(`/api/mods/market/search${query}`);
            const data = await res.json();
            setMarketResults(data.hits || []);
        } catch (e) {
            setMarketError('Search failed. Try again.');
        }
        setMarketLoading(false);
    };

    const runMarketDiscover = async (tab) => {
        setMarketLoading(true);
        setMarketError('');
        setMarketTab(tab);
        try {
            const type = marketType === 'plugins' ? 'plugin' : 'mod';
            const index = tab === 'updated' ? 'updated' : tab === 'trending' ? 'follows' : 'downloads';
            const query = buildQuery({
                type,
                limit: '24',
                index,
                loaders: marketLoader,
                gameVersion: serverVersion
            });
            const res = await apiFetch(`/api/mods/market/discover${query}`);
            const data = await res.json();
            setMarketResults(data.hits || []);
        } catch (e) {
            setMarketError('Discover failed. Try again.');
        }
        setMarketLoading(false);
    };

    const handleInstall = async (projectId) => {
        setInstallingId(projectId);
        try {
            const res = await apiFetch('/api/mods/market/install', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    projectId,
                    target: marketType === 'plugins' ? 'plugins' : 'mods',
                    loaders: marketLoader ? [marketLoader] : [],
                    gameVersion: serverVersion
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Install failed');
            if (view === 'local') fetchMods();
        } catch (e) {
            alert(e.message || 'Install failed');
        }
        setInstallingId('');
    };

    const installBySlug = async (slug) => {
        const res = await apiFetch('/api/mods/market/install', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                projectSlug: slug,
                target: 'plugins',
                loaders: marketLoader ? [marketLoader] : [],
                gameVersion: serverVersion
            })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Install failed');
        return data;
    };

    const openDetails = async (projectId) => {
        setDetailLoading(true);
        setDetailProject(null);
        setDetailVersions([]);
        try {
            const res = await apiFetch(`/api/mods/market/project/${projectId}`);
            const data = await res.json();
            setDetailProject(data);
            setDetailVersionsLoading(true);
            const vquery = buildQuery({
                loaders: marketLoader,
                gameVersion: serverVersion
            });
            const vres = await apiFetch(`/api/mods/market/project/${projectId}/versions${vquery}`);
            const vdata = await vres.json();
            setDetailVersions(vdata || []);
        } catch (e) {
            setMarketError('Failed to load project details.');
        }
        setDetailLoading(false);
        setDetailVersionsLoading(false);
    };

    const installVersion = async (versionId) => {
        setInstallingId(versionId);
        try {
            const res = await apiFetch('/api/mods/market/install', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    projectId: detailProject?.id || detailProject?.project_id,
                    versionId,
                    target: marketType === 'plugins' ? 'plugins' : 'mods',
                    loaders: marketLoader ? [marketLoader] : [],
                    gameVersion: serverVersion
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'Install failed');
        } catch (e) {
            alert(e.message || 'Install failed');
        }
        setInstallingId('');
    };

    const pluginLoaders = ['paper', 'spigot', 'bukkit', 'purpur', 'velocity'];
    const modLoaders = ['fabric', 'forge', 'quilt', 'neoforge'];

    const survivalFullBundle = [
        { name: 'NewSeasons', slug: 'newseasons' },
        { name: 'LevelledMobs', slug: 'levelledmobs' },
        { name: 'AuraSkills', slug: 'auraskills' },
        { name: 'EliteMobs', slug: 'elitemobs' },
        { name: 'OnePlayerSleepX', slug: 'oneplayersleepx' },
        { name: 'EzRTP', slug: 'ezplugins-ezrtp' }
    ];

    const installBundle = async () => {
        if (bundleInstalling) return;
        setBundleInstalling(true);
        setBundleLog([]);
        setBundleProgress({ current: 0, total: survivalFullBundle.length, name: '' });
        for (let i = 0; i < survivalFullBundle.length; i += 1) {
            const item = survivalFullBundle[i];
            setBundleProgress({ current: i + 1, total: survivalFullBundle.length, name: item.name });
            try {
                await installBySlug(item.slug);
                setBundleLog(prev => [...prev, { name: item.name, status: 'ok' }]);
            } catch (e) {
                setBundleLog(prev => [...prev, { name: item.name, status: 'fail', detail: e.message }]);
            }
        }
        setBundleInstalling(false);
        if (view === 'local') fetchMods();
    };

    const restartServer = async () => {
        setRestartLoading(true);
        try {
            await apiFetch('/api/restart', { method: 'POST' });
        } catch (e) {
            alert('Failed to restart server');
        }
        setRestartLoading(false);
    };

    const openLogModal = async (modName) => {
        const base = modName.replace(/\.jar$/i, '').replace(/\.disabled$/i, '');
        setLogModalTitle(base);
        setLogModalOpen(true);
        setLogLoading(true);
        try {
            const res = await apiFetch(`/api/logs?contains=${encodeURIComponent(base)}&limit=200`);
            const data = await res.json();
            setLogLines(data.lines || []);
        } catch (e) {
            setLogLines(['Failed to load logs.']);
        }
        setLogLoading(false);
    };

    return (
        <div className="flex flex-col h-full">
            {logModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
                    <div className="w-[90%] max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                            <div className="text-white font-semibold">Logs: {logModalTitle}</div>
                            <button
                                onClick={() => setLogModalOpen(false)}
                                className="px-3 py-1.5 text-sm text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
                            >
                                Close
                            </button>
                        </div>
                        <div className="p-4 max-h-[60vh] overflow-y-auto text-xs font-mono text-slate-300 bg-slate-950">
                            {logLoading ? (
                                <div className="text-slate-400">Loading logs...</div>
                            ) : logLines.length === 0 ? (
                                <div className="text-slate-500">No matching logs found.</div>
                            ) : (
                                <pre className="whitespace-pre-wrap">{logLines.join('\n')}</pre>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {/* Header */}
            <div className="px-4 py-4 bg-slate-900/50 border-b border-slate-800/50">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <h2 className="text-xl font-bold text-white">Plugins & Mods</h2>
                        {view === 'local' && (
                            <p className="text-slate-400 text-sm mt-1">
                                {enabledCount} active, {disabledCount} disabled
                            </p>
                        )}
                    </div>
                    {view === 'local' && (
                        <div className="flex items-center gap-2">
                            {localTarget === 'mods' && (
                                <>
                                    <button
                                        onClick={async () => {
                                            try {
                                                const res = await apiFetch('/api/mods/links?target=mods');
                                                const data = await res.json();
                                                const list = data.urls || [];
                                                if (list.length === 0) {
                                                    alert('No download links available. Only mods installed from Marketplace have links.');
                                                    return;
                                                }
                                                await navigator.clipboard.writeText(list.join('\n'));
                                                alert('Download links copied to clipboard.');
                                            } catch (e) {
                                                alert('Failed to copy links.');
                                            }
                                        }}
                                        className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                                    >
                                        Copy Mod Links
                                    </button>
                                    <button
                                        onClick={async () => {
                                            const url = apiUrl('/api/mods/bundle?target=mods');
                                            try {
                                                await navigator.clipboard.writeText(url);
                                                alert('Bundle URL copied. Paste into browser to download all mods.');
                                            } catch (e) {
                                                window.open(url, '_blank');
                                            }
                                        }}
                                        className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition"
                                    >
                                        Copy Bundle URL
                                    </button>
                                    <a
                                        href={apiUrl('/api/mods/bundle?target=mods')}
                                        className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition"
                                    >
                                        Download Bundle
                                    </a>
                                </>
                            )}
                            <label className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm cursor-pointer transition ${uploading
                                    ? 'bg-slate-700 text-slate-400 cursor-wait'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                                }`}>
                                {uploading ? (
                                    <>
                                        <RefreshCw size={16} className="animate-spin" />
                                        Uploading...
                                    </>
                                ) : (
                                    <>
                                        <Upload size={16} />
                                        Import JAR
                                    </>
                                )}
                                <input
                                    type="file"
                                    accept=".jar"
                                    multiple
                                    onChange={handleFileInput}
                                    className="hidden"
                                    disabled={uploading}
                                />
                            </label>
                        </div>
                    )}
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-2 mb-3">
                    <button
                        onClick={() => setView('local')}
                        className={`px-3 py-2 rounded-lg text-sm font-medium transition ${view === 'local' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                    >
                        Local Library
                    </button>
                    <button
                        onClick={() => setView('market')}
                        className={`px-3 py-2 rounded-lg text-sm font-medium transition ${view === 'market' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                    >
                        Marketplace
                    </button>
                </div>

                {view === 'local' ? (
                    <>
                        <div className="flex items-center gap-2 mb-3">
                            <button
                                onClick={() => { setLocalTarget('plugins'); setSearchQuery(''); }}
                                className={`px-3 py-2 rounded-lg text-sm font-medium transition ${localTarget === 'plugins' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                            >
                                Plugins
                            </button>
                            <button
                                onClick={() => { setLocalTarget('mods'); setSearchQuery(''); }}
                                className={`px-3 py-2 rounded-lg text-sm font-medium transition ${localTarget === 'mods' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                            >
                                Mods
                            </button>
                        </div>
                        <div className="relative">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search local files..."
                                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
                            />
                        </div>
                    </>
                ) : (
                    <>
                        <div className="grid grid-cols-3 gap-2 mb-3">
                            <button
                                onClick={() => setMarketType('plugins')}
                                className={`px-3 py-2 rounded-lg text-sm font-medium transition ${marketType === 'plugins' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                            >
                                Plugins
                            </button>
                            <button
                                onClick={() => setMarketType('mods')}
                                className={`px-3 py-2 rounded-lg text-sm font-medium transition ${marketType === 'mods' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                            >
                                Mods
                            </button>
                            <select
                                value={marketLoader}
                                onChange={(e) => setMarketLoader(e.target.value)}
                                className="bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
                            >
                                <option value="">All loaders</option>
                                {(marketType === 'plugins' ? pluginLoaders : modLoaders).map((l) => (
                                    <option key={l} value={l}>{l}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input
                                    type="text"
                                    value={marketQuery}
                                    onChange={(e) => setMarketQuery(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && runMarketSearch()}
                                    placeholder="Search Modrinth..."
                                    className="w-full bg-slate-800/50 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500/50"
                                />
                            </div>
                            <button
                                onClick={runMarketSearch}
                                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition"
                            >
                                Search
                            </button>
                        </div>
                        <div className="flex items-center justify-between mt-3">
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => runMarketDiscover('top')}
                                    className={`px-3 py-2 rounded-lg text-xs font-semibold transition ${marketTab === 'top' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                                >
                                    Top Downloads
                                </button>
                                <button
                                    onClick={() => runMarketDiscover('trending')}
                                    className={`px-3 py-2 rounded-lg text-xs font-semibold transition ${marketTab === 'trending' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                                >
                                    Trending
                                </button>
                                <button
                                    onClick={() => runMarketDiscover('updated')}
                                    className={`px-3 py-2 rounded-lg text-xs font-semibold transition ${marketTab === 'updated' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                                >
                                    Updated
                                </button>
                            </div>
                            <div className="text-[11px] text-slate-500">
                                Server: {serverType || 'paper'} {serverVersion || ''}
                            </div>
                        </div>
                        <div className="mt-3 p-3 rounded-xl border border-blue-500/20 bg-blue-500/5">
                            <div className="flex items-center justify-between">
                                <div>
                                    <div className="text-sm text-white font-semibold">Survival+ Full Bundle</div>
                                    <div className="text-xs text-slate-400">NewSeasons, LevelledMobs, AuraSkills, EliteMobs, OnePlayerSleepX, EzRTP</div>
                                </div>
                                <button
                                    onClick={installBundle}
                                    disabled={bundleInstalling}
                                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-semibold transition"
                                >
                                    {bundleInstalling ? 'Installing...' : 'Install Bundle'}
                                </button>
                            </div>
                            {bundleInstalling && (
                                <div className="mt-3 text-xs text-slate-400">
                                    Installing {bundleProgress.current}/{bundleProgress.total}: {bundleProgress.name}
                                </div>
                            )}
                            {bundleLog.length > 0 && (
                                <div className="mt-3 grid grid-cols-2 gap-2">
                                    {bundleLog.map((entry, idx) => (
                                        <div key={`${entry.name}-${idx}`} className={`text-xs px-2 py-1 rounded-lg border ${entry.status === 'ok'
                                                ? 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10'
                                                : 'border-rose-500/30 text-rose-400 bg-rose-500/10'
                                            }`}>
                                            {entry.name} {entry.status === 'ok' ? 'installed' : 'failed'}
                                        </div>
                                    ))}
                                </div>
                            )}
                            {serverType && !['paper', 'spigot', 'purpur', 'pufferfish', 'bukkit', 'velocity'].includes(serverType) && (
                                <div className="mt-3 text-xs text-rose-400">
                                    Warning: current server type may not support plugins. Switch to Paper/Spigot/Purpur.
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>

            {/* Drop Zone */}
            {view === 'local' && (
                <div
                    className={`mx-4 mt-4 p-4 border-2 border-dashed rounded-xl transition-all ${dragOver
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-slate-700 hover:border-slate-600'
                        }`}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                >
                    <div className="flex flex-col items-center text-center py-2">
                        <Upload size={24} className={dragOver ? 'text-emerald-400' : 'text-slate-500'} />
                        <span className={`text-sm mt-2 ${dragOver ? 'text-emerald-400' : 'text-slate-500'}`}>
                            {dragOver ? 'Drop to import' : 'Drag and drop JAR files here'}
                        </span>
                    </div>
                </div>
            )}
            {view === 'local' && restartPending && (
                <div className="mx-4 mt-3 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-center justify-between">
                    <div className="text-sm text-amber-300">Some plugins were installed while server is running. Restart required.</div>
                    <button
                        onClick={restartServer}
                        disabled={restartLoading}
                        className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-slate-700 disabled:text-slate-400 text-white text-sm font-semibold transition"
                    >
                        {restartLoading ? 'Restarting...' : 'Restart Now'}
                    </button>
                </div>
            )}

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4">
                {view === 'local' ? (
                    loading ? (
                        <div className="flex items-center justify-center h-full">
                            <RefreshCw size={24} className="text-emerald-500 animate-spin" />
                        </div>
                    ) : filteredMods.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500">
                            <Package size={48} className="mb-3 opacity-50" />
                            <span className="font-medium mb-1">
                                {searchQuery ? 'No matches found' : `No ${localTarget} installed`}
                            </span>
                            <span className="text-sm">
                                {searchQuery ? 'Try a different search term' : 'Import JAR files to get started'}
                            </span>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {filteredMods.map(mod => (
                                <div
                                    key={mod.name}
                                    className={`flex items-center justify-between p-4 rounded-xl border transition-all ${mod.enabled
                                            ? 'bg-slate-800/30 border-slate-700/50 hover:border-slate-600/50'
                                            : 'bg-slate-900/30 border-slate-800/50 opacity-60'
                                        }`}
                                >
                                    <div className="flex items-center gap-4">
                                        <div className={`w-3 h-3 rounded-full ${mod.enabled ? 'bg-emerald-500' : 'bg-slate-600'}`} />
                                        <div className={`p-2.5 rounded-xl ${mod.enabled ? 'bg-emerald-500/10' : 'bg-slate-800'}`}>
                                            <Package size={20} className={mod.enabled ? 'text-emerald-400' : 'text-slate-500'} />
                                        </div>
                                        <div>
                                            <div className={`font-medium ${mod.enabled ? 'text-white' : 'text-slate-400 line-through'}`}>
                                                {mod.name.replace('.jar', '').replace('.disabled', '')}
                                            </div>
                                        <div className="text-xs text-slate-500">
                                            {mod.statusLabel || (mod.enabled ? 'Active' : 'Disabled')}
                                            {mod.detail ? ` - ${mod.detail}` : ''}
                                            {mod.error ? ` | ${mod.error.slice(0, 120)}` : ''}
                                        </div>
                                    </div>
                                </div>

                                    <div className="flex items-center gap-2">
                                        <span className={`text-[10px] px-2 py-1 rounded-full border ${mod.status === 'active'
                                                ? 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10'
                                                : mod.status === 'pending_restart'
                                                    ? 'border-amber-500/30 text-amber-400 bg-amber-500/10'
                                                    : mod.status === 'disabled'
                                                        ? 'border-slate-600 text-slate-400 bg-slate-800'
                                                        : mod.status === 'not_loaded'
                                                            ? 'border-rose-500/30 text-rose-400 bg-rose-500/10'
                                                        : mod.status === 'error'
                                                            ? 'border-rose-500/30 text-rose-400 bg-rose-500/10'
                                                            : mod.status === 'incompatible'
                                                                ? 'border-rose-500/30 text-rose-400 bg-rose-500/10'
                                                                : mod.status === 'invalid'
                                                                    ? 'border-rose-500/30 text-rose-400 bg-rose-500/10'
                                                                    : 'border-slate-700 text-slate-400 bg-slate-900'
                                            }`}>
                                            {mod.statusLabel || 'Unknown'}
                                        </span>
                                        <button
                                            onClick={() => handleToggle(mod.name)}
                                            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition ${mod.enabled
                                                    ? 'bg-slate-700 hover:bg-slate-600 text-slate-300'
                                                    : 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30'
                                                }`}
                                            disabled={mod.status === 'unsupported' || mod.status === 'invalid'}
                                        >
                                            {mod.enabled ? (
                                                <>
                                                    <PowerOff size={14} />
                                                    Disable
                                                </>
                                            ) : (
                                                <>
                                                    <Power size={14} />
                                                    Enable
                                                </>
                                            )}
                                        </button>
                                        {(mod.status === 'error' || mod.status === 'not_loaded') && (
                                            <button
                                                onClick={() => openLogModal(mod.name)}
                                                className="px-3 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition"
                                            >
                                                View Logs
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleDelete(mod.name)}
                                            className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )
                ) : (
                    marketLoading ? (
                        <div className="flex items-center justify-center h-full">
                            <RefreshCw size={24} className="text-blue-500 animate-spin" />
                        </div>
                    ) : marketResults.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500">
                            <Store size={48} className="mb-3 opacity-50" />
                            <span className="font-medium mb-1">
                                {marketQuery ? 'No results' : 'Search Modrinth to install'}
                            </span>
                            <span className="text-sm">
                                {marketQuery ? 'Try another keyword or loader' : 'Find popular mods and plugins in one click'}
                            </span>
                            {marketError && <span className="text-xs text-red-400 mt-2">{marketError}</span>}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {(detailProject || detailLoading) && (
                                <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5">
                                    {detailLoading ? (
                                        <div className="flex items-center gap-3 text-blue-400 text-sm">
                                            <RefreshCw size={16} className="animate-spin" />
                                            Loading project details...
                                        </div>
                                    ) : detailProject ? (
                                        <div className="space-y-3">
                                            <div className="flex items-start gap-3">
                                                <div className="w-12 h-12 rounded-lg bg-slate-800 flex items-center justify-center overflow-hidden">
                                                    {detailProject.icon_url ? (
                                                        <img src={detailProject.icon_url} alt={detailProject.title} className="w-full h-full object-cover" />
                                                    ) : (
                                                        <Package size={20} className="text-slate-400" />
                                                    )}
                                                </div>
                                                <div className="flex-1">
                                                    <div className="text-white font-semibold">{detailProject.title}</div>
                                                    <div className="text-xs text-slate-500">{detailProject.slug}</div>
                                                    <div className="text-xs text-slate-400 mt-2">{detailProject.description}</div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <a
                                                        href={`https://modrinth.com/project/${detailProject.slug}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="p-2 text-slate-500 hover:text-blue-400 hover:bg-blue-500/10 rounded-lg transition"
                                                    >
                                                        <ExternalLink size={14} />
                                                    </a>
                                                    <button
                                                        onClick={() => setDetailProject(null)}
                                                        className="px-3 py-2 text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800/50 rounded-lg transition"
                                                    >
                                                        Close
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-3 gap-3 text-xs text-slate-500">
                                                <div>Downloads: {detailProject.downloads?.toLocaleString?.() || detailProject.downloads}</div>
                                                <div>Followers: {detailProject.followers?.toLocaleString?.() || detailProject.followers}</div>
                                                <div>Updated: {detailProject.updated?.slice(0, 10)}</div>
                                            </div>
                                            <div className="mt-2">
                                                <div className="text-xs text-slate-400 mb-2">Available Versions</div>
                                                {detailVersionsLoading ? (
                                                    <div className="flex items-center gap-2 text-xs text-slate-500">
                                                        <RefreshCw size={14} className="animate-spin" /> Loading versions...
                                                    </div>
                                                ) : detailVersions.length === 0 ? (
                                                    <div className="text-xs text-slate-500">No compatible versions for your server.</div>
                                                ) : (
                                                    <div className="space-y-2">
                                                        {detailVersions.slice(0, 5).map((v) => (
                                                            <div key={v.id} className="flex items-center justify-between bg-slate-900/40 border border-slate-800 rounded-lg px-3 py-2">
                                                                <div>
                                                                    <div className="text-sm text-white">{v.version_number}</div>
                                                                    <div className="text-xs text-slate-500">{v.date_published?.slice(0, 10)}</div>
                                                                </div>
                                                                <button
                                                                    onClick={() => installVersion(v.id)}
                                                                    disabled={installingId === v.id}
                                                                    className="px-3 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition"
                                                                >
                                                                    {installingId === v.id ? 'Installing...' : 'Install'}
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-3">
                                {marketResults.map((item) => (
                                    <div key={item.project_id} className="p-4 rounded-xl border border-slate-800 bg-slate-900/40">
                                        <div className="flex items-start gap-3">
                                            <div className="w-12 h-12 rounded-lg bg-slate-800 flex items-center justify-center overflow-hidden">
                                                {item.icon_url ? (
                                                    <img src={item.icon_url} alt={item.title} className="w-full h-full object-cover" />
                                                ) : (
                                                    <Package size={20} className="text-slate-400" />
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="text-white font-semibold truncate">{item.title}</div>
                                                <div className="text-xs text-slate-500 truncate">{item.author}</div>
                                                <div className="text-xs text-slate-400 mt-2">{item.description}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between mt-3">
                                            <div className="text-xs text-slate-500">
                                                {item.downloads?.toLocaleString?.() || item.downloads} downloads
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => openDetails(item.project_id)}
                                                    className="px-3 py-2 text-xs font-semibold text-blue-400 bg-blue-500/10 rounded-lg hover:bg-blue-500/20 transition"
                                                >
                                                    Details
                                                </button>
                                                <a
                                                    href={`https://modrinth.com/project/${item.slug}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="p-2 text-slate-500 hover:text-blue-400 hover:bg-blue-500/10 rounded-lg transition"
                                                    title="Open on Modrinth"
                                                >
                                                    <ExternalLink size={14} />
                                                </a>
                                                <button
                                                    onClick={() => handleInstall(item.project_id)}
                                                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition"
                                                    disabled={installingId === item.project_id}
                                                >
                                                    <Download size={14} />
                                                    {installingId === item.project_id ? 'Installing...' : 'Install'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
                )}
            </div>

            {/* Footer Info */}
            <div className="px-4 py-3 bg-slate-900/50 border-t border-slate-800/50">
                <div className="flex items-start gap-2 text-xs text-slate-500">
                    <Info size={14} className="flex-shrink-0 mt-0.5" />
                    {view === 'local' ? (
                        <span>
                            {localTarget === 'plugins' ? 'Plugins' : 'Mods'} go in the{' '}
                            <code className="px-1 bg-slate-800 rounded">{localTarget}/</code> folder. Changes require a server restart to take effect.
                        </span>
                    ) : (
                        <span>
                            Marketplace installs the latest compatible file directly to your server folder.
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Mods;
