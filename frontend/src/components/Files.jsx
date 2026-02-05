
import React, { useState, useEffect, useCallback } from 'react';
import {
    FolderOpen,
    File,
    ArrowUp,
    Edit3,
    Save,
    X,
    RefreshCw,
    Folder,
    FileText,
    FileCode,
    FileJson,
    Image,
    Archive,
    ChevronRight,
    Search
} from 'lucide-react';
import { apiFetch, apiUrl } from '../lib/api';

const Files = () => {
    const [path, setPath] = useState('');
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editingFile, setEditingFile] = useState(null);
    const [fileContent, setFileContent] = useState('');
    const [saving, setSaving] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const fetchFiles = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiFetch(`/api/files/list?path=${encodeURIComponent(path)}`);
            const data = await res.json();
            setFiles(data);
        } catch (e) {
            console.error('Failed to fetch files:', e);
        }
        setLoading(false);
    }, [path]);

    useEffect(() => {
        fetchFiles();
    }, [fetchFiles]);

    const handleNavigate = (folderName) => {
        setPath(path ? `${path}/${folderName}` : folderName);
    };

    const handleBack = () => {
        if (!path) return;
        const parts = path.split('/');
        parts.pop();
        setPath(parts.join('/'));
    };

    const handleEdit = async (fileName) => {
        const filePath = path ? `${path}/${fileName}` : fileName;
        const res = await fetch(apiUrl(`/api/files/content?path=${encodeURIComponent(filePath)}`));
        if (res.ok) {
            const data = await res.json();
            setEditingFile({ name: fileName, path: filePath });
            setFileContent(data.content);
        } else {
            alert('Cannot read this file type');
        }
    };

    const handleSave = async () => {
        setSaving(true);
        await apiFetch('/api/files/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: editingFile.path, content: fileContent })
        });
        setSaving(false);
        setEditingFile(null);
        fetchFiles();
    };

    const getFileIcon = (name, isDir) => {
        if (isDir) return <Folder size={20} className="text-amber-400" />;

        const ext = name.split('.').pop().toLowerCase();
        switch (ext) {
            case 'json':
                return <FileJson size={20} className="text-yellow-400" />;
            case 'yml':
            case 'yaml':
            case 'properties':
                return <FileCode size={20} className="text-purple-400" />;
            case 'txt':
            case 'log':
                return <FileText size={20} className="text-slate-400" />;
            case 'jar':
                return <Archive size={20} className="text-red-400" />;
            case 'png':
            case 'jpg':
            case 'jpeg':
            case 'gif':
                return <Image size={20} className="text-pink-400" />;
            default:
                return <File size={20} className="text-slate-400" />;
        }
    };

    const isEditable = (name) => {
        const ext = name.split('.').pop().toLowerCase();
        return ['txt', 'json', 'yml', 'yaml', 'properties', 'log', 'cfg', 'conf', 'ini', 'md'].includes(ext);
    };

    const formatSize = (bytes) => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    const filteredFiles = files.filter(f =>
        f.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Breadcrumb navigation
    const pathParts = path ? path.split('/') : [];

    // File Editor View
    if (editingFile) {
        return (
            <div className="flex flex-col h-full bg-slate-900/30">
                {/* Editor Header */}
                <div className="flex items-center justify-between px-4 py-3 bg-slate-900/50 border-b border-slate-800/50">
                    <div className="flex items-center gap-3">
                        <FileCode size={18} className="text-purple-400" />
                        <span className="text-white font-medium">{editingFile.name}</span>
                        <span className="text-slate-500 text-sm font-mono">/{editingFile.path}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium transition disabled:opacity-50"
                        >
                            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                            {saving ? 'Saving...' : 'Save'}
                        </button>
                        <button
                            onClick={() => setEditingFile(null)}
                            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Editor Content */}
                <div className="flex-1 overflow-hidden">
                    <textarea
                        value={fileContent}
                        onChange={(e) => setFileContent(e.target.value)}
                        className="w-full h-full bg-[#0c0f1a] text-slate-200 font-mono text-sm p-4 resize-none focus:outline-none leading-relaxed"
                        spellCheck={false}
                    />
                </div>

                {/* Editor Footer */}
                <div className="flex items-center justify-between px-4 py-2 bg-slate-900/50 border-t border-slate-800/50 text-xs text-slate-500">
                    <span>{fileContent.split('\n').length} lines</span>
                    <span>{new TextEncoder().encode(fileContent).length} bytes</span>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full">
            {/* Header */}
            <div className="px-4 py-3 bg-slate-900/50 border-b border-slate-800/50">
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleBack}
                            disabled={!path}
                            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                            <ArrowUp size={18} />
                        </button>

                        {/* Breadcrumb */}
                        <div className="flex items-center gap-1 text-sm">
                            <button
                                onClick={() => setPath('')}
                                className="text-slate-400 hover:text-white transition"
                            >
                                Server
                            </button>
                            {pathParts.map((part, i) => (
                                <React.Fragment key={i}>
                                    <ChevronRight size={14} className="text-slate-600" />
                                    <button
                                        onClick={() => setPath(pathParts.slice(0, i + 1).join('/'))}
                                        className="text-slate-400 hover:text-white transition"
                                    >
                                        {part}
                                    </button>
                                </React.Fragment>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={fetchFiles}
                            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
                        >
                            <RefreshCw size={16} />
                        </button>
                    </div>
                </div>

                {/* Search */}
                <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search files..."
                        className="w-full bg-slate-800/50 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
                    />
                </div>
            </div>

            {/* File List */}
            <div className="flex-1 overflow-y-auto p-2">
                {loading ? (
                    <div className="flex items-center justify-center h-full">
                        <RefreshCw size={24} className="text-emerald-500 animate-spin" />
                    </div>
                ) : filteredFiles.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-slate-500">
                        <FolderOpen size={48} className="mb-3 opacity-50" />
                        <span>{searchQuery ? 'No files match your search' : 'This folder is empty'}</span>
                    </div>
                ) : (
                    <div className="space-y-1">
                        {filteredFiles.map(f => (
                            <div
                                key={f.name}
                                className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-800/50 transition-all group cursor-pointer"
                                onClick={() => f.isDirectory ? handleNavigate(f.name) : (isEditable(f.name) ? handleEdit(f.name) : null)}
                            >
                                <div className="flex items-center gap-3">
                                    {getFileIcon(f.name, f.isDirectory)}
                                    <div>
                                        <span className={`font-medium ${f.isDirectory ? 'text-white' : 'text-slate-300'}`}>
                                            {f.name}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {!f.isDirectory && (
                                        <>
                                            <span className="text-slate-500 text-sm">{formatSize(f.size)}</span>
                                            {isEditable(f.name) && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handleEdit(f.name); }}
                                                    className="p-1.5 text-slate-500 hover:text-emerald-400 hover:bg-slate-700 rounded-lg opacity-0 group-hover:opacity-100 transition"
                                                >
                                                    <Edit3 size={14} />
                                                </button>
                                            )}
                                        </>
                                    )}
                                    {f.isDirectory && (
                                        <ChevronRight size={16} className="text-slate-600 group-hover:text-slate-400 transition" />
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Footer */}
            <div className="px-4 py-2 bg-slate-900/50 border-t border-slate-800/50 text-xs text-slate-500">
                {filteredFiles.length} items | {filteredFiles.filter(f => f.isDirectory).length} folders, {filteredFiles.filter(f => !f.isDirectory).length} files
            </div>
        </div>
    );
};

export default Files;
