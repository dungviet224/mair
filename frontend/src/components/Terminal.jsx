
import React, { useEffect, useRef, useState } from 'react';
import { Terminal as Xterm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import { Send, Trash2, Download } from 'lucide-react';
import { apiFetch } from '../lib/api';

const Terminal = ({ socket, logs, onClear }) => {
    const terminalRef = useRef(null);
    const xtermRef = useRef(null);
    const fitAddonRef = useRef(null);
    const [commandInput, setCommandInput] = useState('');
    const [commandHistory, setCommandHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [isReady, setIsReady] = useState(false);
    const logsRef = useRef(0); // Track number of logs written

    useEffect(() => {
        if (!terminalRef.current || xtermRef.current) return;

        // Wait for container to have dimensions
        const container = terminalRef.current;
        if (container.offsetWidth === 0 || container.offsetHeight === 0) {
            // Container not ready, wait
            const checkInterval = setInterval(() => {
                if (container.offsetWidth > 0 && container.offsetHeight > 0) {
                    clearInterval(checkInterval);
                    initTerminal();
                }
            }, 100);
            return () => clearInterval(checkInterval);
        } else {
            initTerminal();
        }

        function initTerminal() {
            // Initialize XTerm with premium theme
            const term = new Xterm({
                cursorBlink: true,
                cursorStyle: 'bar',
                cursorWidth: 2,
                rows: 20,
                cols: 80,
                theme: {
                    background: '#0c0f1a',
                    foreground: '#e2e8f0',
                    cursor: '#10b981',
                    cursorAccent: '#0c0f1a',
                    selection: 'rgba(16, 185, 129, 0.3)',
                    black: '#1e293b',
                    red: '#ef4444',
                    green: '#22c55e',
                    yellow: '#eab308',
                    blue: '#3b82f6',
                    magenta: '#d946ef',
                    cyan: '#06b6d4',
                    white: '#f8fafc',
                    brightBlack: '#475569',
                    brightRed: '#f87171',
                    brightGreen: '#4ade80',
                    brightYellow: '#facc15',
                    brightBlue: '#60a5fa',
                    brightMagenta: '#e879f9',
                    brightCyan: '#22d3ee',
                    brightWhite: '#ffffff',
                },
                fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", monospace',
                fontSize: 13,
                lineHeight: 1.5,
                fontWeight: 400,
                fontWeightBold: 600,
                letterSpacing: 0,
                scrollback: 5000,
                convertEol: true,
            });

            const fitAddon = new FitAddon();
            term.loadAddon(fitAddon);

            term.open(container);

            xtermRef.current = term;
            fitAddonRef.current = fitAddon;

            // Delay fit to ensure container is sized
            setTimeout(() => {
                try {
                    if (fitAddonRef.current && container.offsetWidth > 0) {
                        fitAddonRef.current.fit();
                    }
                } catch (e) {
                    console.warn('Fit failed:', e);
                }
                setIsReady(true);
            }, 200);
        }

        return () => {
            if (xtermRef.current) {
                xtermRef.current.dispose();
                xtermRef.current = null;
            }
        };
    }, []);

    // Colorize and format log lines
    const processLog = (line) => {
        let output = line;

        // System messages
        if (line.includes('[System]')) {
            output = output.replace('[System]', '\x1b[38;5;141m[System]\x1b[0m');
        }

        // Playit messages
        if (line.includes('[Playit]')) {
            output = output.replace('[Playit]', '\x1b[38;5;45m[Playit]\x1b[0m');
        }

        // Log levels
        if (line.includes('INFO')) {
            output = output.replace(/INFO/g, '\x1b[36mINFO\x1b[0m');
        }
        if (line.includes('WARN')) {
            output = output.replace(/WARN/g, '\x1b[33mWARN\x1b[0m');
        }
        if (line.includes('ERROR') || line.includes('Error') || line.includes('Exception')) {
            return `\x1b[31m${line}\x1b[0m`;
        }

        // Timestamps [HH:MM:SS]
        output = output.replace(/^\[(\d{1,2}:\d{2}:\d{2}(?:\s?[AP]M)?)\]/, '\x1b[90m[$1]\x1b[0m');

        // Player join/leave
        if (line.includes('joined the game')) {
            output = output.replace(/([\w_]+) joined the game/, '\x1b[32m$1 joined the game\x1b[0m');
        }
        if (line.includes('left the game')) {
            output = output.replace(/([\w_]+) left the game/, '\x1b[33m$1 left the game\x1b[0m');
        }

        // Commands (lines starting with >)
        if (line.startsWith('>')) {
            return `\x1b[38;5;75m${line}\x1b[0m`;
        }

        return output;
    };

    // Write logs to terminal when they change
    useEffect(() => {
        if (!xtermRef.current || !isReady) return;

        // If logs were cleared (onClear called), clear terminal
        if (logs.length === 0) {
            xtermRef.current.clear();
            logsRef.current = 0;
            return;
        }

        // If this is the first write (e.g. tab switched back), write all logs
        if (logsRef.current === 0) {
            xtermRef.current.writeln('\x1b[90m================================================================\x1b[0m');
            xtermRef.current.writeln('\x1b[38;5;141m  Welcome to MineReal Console\x1b[0m');
            xtermRef.current.writeln('\x1b[90m================================================================\x1b[0m');
            xtermRef.current.writeln('');
            logs.forEach(l => xtermRef.current.writeln(processLog(l)));
            logsRef.current = logs.length;
        } else if (logs.length > logsRef.current) {
            // Write only new logs
            const newLogs = logs.slice(logsRef.current);
            newLogs.forEach(l => xtermRef.current.writeln(processLog(l)));
            logsRef.current = logs.length;
        }
    }, [logs, isReady]);

    // Socket event handlers (not needed for logs anymore)
    useEffect(() => {
        if (!socket) return;
        // Commands are reflected through server logs
    }, [socket]);

    // Resize observer
    useEffect(() => {
        if (!terminalRef.current) return;

        const resizeObserver = new ResizeObserver(() => {
            try {
                if (fitAddonRef.current && terminalRef.current.offsetWidth > 0) {
                    fitAddonRef.current.fit();
                }
            } catch (e) {
                // Ignore fit errors
            }
        });
        resizeObserver.observe(terminalRef.current);

        return () => resizeObserver.disconnect();
    }, []);

    const handleSendCommand = () => {
        if (!commandInput.trim()) return;

        apiFetch('/api/command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cmd: commandInput })
        });

        // Add to history
        setCommandHistory(prev => {
            const newHistory = [commandInput, ...prev.filter(c => c !== commandInput)].slice(0, 50);
            return newHistory;
        });
        setHistoryIndex(-1);
        setCommandInput('');
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            handleSendCommand();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (commandHistory.length > 0) {
                const newIndex = Math.min(historyIndex + 1, commandHistory.length - 1);
                setHistoryIndex(newIndex);
                setCommandInput(commandHistory[newIndex]);
            }
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (historyIndex > 0) {
                const newIndex = historyIndex - 1;
                setHistoryIndex(newIndex);
                setCommandInput(commandHistory[newIndex]);
            } else if (historyIndex === 0) {
                setHistoryIndex(-1);
                setCommandInput('');
            }
        }
    };

    const handleClear = () => {
        if (onClear) onClear();
        if (xtermRef.current) {
            xtermRef.current.clear();
        }
    };

    const handleExport = () => {
        // Export terminal content
        const content = [];
        const buffer = xtermRef.current?.buffer?.active;
        if (buffer) {
            for (let i = 0; i < buffer.length; i++) {
                const line = buffer.getLine(i);
                if (line) {
                    content.push(line.translateToString());
                }
            }
        }

        const blob = new Blob([content.join('\n')], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `minereal-log-${new Date().toISOString().slice(0, 10)}.txt`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // Quick command buttons
    const quickCommands = [
        { label: 'List', cmd: 'list', color: 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30' },
        { label: 'Save', cmd: 'save-all', color: 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30' },
        { label: 'Day', cmd: 'time set day', color: 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30' },
        { label: 'Night', cmd: 'time set night', color: 'bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30' },
        { label: 'Clear', cmd: 'weather clear', color: 'bg-cyan-500/20 text-cyan-400 hover:bg-cyan-500/30' },
        { label: 'TPS', cmd: 'tps', color: 'bg-purple-500/20 text-purple-400 hover:bg-purple-500/30' },
        { label: 'Stop', cmd: 'stop', color: 'bg-red-500/20 text-red-400 hover:bg-red-500/30' },
    ];

    return (
        <div className="w-full h-full flex flex-col bg-[#0c0f1a]">
            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 py-2 bg-slate-900/50 border-b border-slate-800/50">
                <div className="flex items-center gap-2">
                    {quickCommands.map(({ label, cmd, color }) => (
                        <button
                            key={cmd}
                            onClick={() => {
                                apiFetch('/api/command', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ cmd })
                                });
                            }}
                            className={`px-3 py-1 text-xs font-medium rounded-lg transition ${color}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleClear}
                        className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
                        title="Clear Console"
                    >
                        <Trash2 size={16} />
                    </button>
                    <button
                        onClick={handleExport}
                        className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
                        title="Export Logs"
                    >
                        <Download size={16} />
                    </button>
                </div>
            </div>
            <div className="px-4 py-2 bg-slate-900/40 border-b border-slate-800/50">
                <div className="flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-400">Direct IPv6 connect</div>
                    <button
                        onClick={async () => {
                            try {
                                const res = await apiFetch('/api/settings');
                                const data = await res.json();
                                const addr = data?.ipv6?.address;
                                if (!data?.ipv6?.enabled || !addr) {
                                    alert('IPv6 not configured in Settings.');
                                    return;
                                }
                                const text = `[${addr}]:25565`;
                                await navigator.clipboard.writeText(text);
                                alert('IPv6 address copied.');
                            } catch (e) {
                                alert('Failed to copy IPv6 address.');
                            }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition"
                    >
                        Copy IPv6 Address
                    </button>
                </div>
            </div>

            {/* Terminal Display */}
            <div
                ref={terminalRef}
                className="flex-1 p-2 overflow-hidden"
                style={{ minHeight: '200px' }}
            />

            {/* Command Input */}
            <div className="flex items-center gap-2 px-4 py-3 bg-slate-900/50 border-t border-slate-800/50">
                <span className="text-emerald-500 font-mono font-bold">{'>'}</span>
                <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Enter command... (Up/Down for history)"
                    className="flex-1 bg-transparent text-white font-mono text-sm outline-none placeholder:text-slate-600"
                    autoComplete="off"
                    spellCheck="false"
                />
                <button
                    onClick={handleSendCommand}
                    disabled={!commandInput.trim()}
                    className="p-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg transition"
                >
                    <Send size={16} />
                </button>
            </div>
        </div>
    );
};

export default Terminal;
