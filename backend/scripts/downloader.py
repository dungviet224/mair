#!/usr/bin/env python3
"""
MineReal Download Manager
A robust download utility for downloading large files with progress tracking.
Designed to be called from Node.js backend via child_process.

Usage:
    python downloader.py <url> <destination_path> [--extract] [--extract-to <path>]

Examples:
    python downloader.py https://example.com/file.zip ./downloads/file.zip
    python downloader.py https://example.com/java.zip ./java.zip --extract --extract-to ./java-runtime

Output (JSON to stdout):
    {"status": "progress", "percent": 50, "downloaded": 52428800, "total": 104857600, "speed": "5.2 MB/s"}
    {"status": "complete", "path": "./downloads/file.zip", "size": 104857600}
    {"status": "error", "message": "Connection failed"}
"""

import sys
import os
import json
import time
import zipfile
import shutil
import urllib.request
import ssl
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.error import URLError, HTTPError


def emit(data):
    """Emit JSON data to stdout for Node.js to read"""
    print(json.dumps(data), flush=True)


def format_size(bytes_size):
    """Format bytes to human readable string"""
    for unit in ['B', 'KB', 'MB', 'GB']:
        if bytes_size < 1024:
            return f"{bytes_size:.1f} {unit}"
        bytes_size /= 1024
    return f"{bytes_size:.1f} TB"


def format_speed(bytes_per_sec):
    """Format speed to human readable string"""
    return f"{format_size(bytes_per_sec)}/s"


class DownloadManager:
    def __init__(self):
        self.chunk_size = 1024 * 1024  # 1MB chunks
        self.timeout = 300  # 5 minutes timeout
        self.max_retries = 3
        
    def download(self, url, dest_path, extract=False, extract_to=None):
        """Download file from URL to destination path"""
        dest_path = Path(dest_path).resolve()
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Create SSL context that allows redirects
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        
        for attempt in range(self.max_retries):
            try:
                emit({"status": "starting", "url": url, "attempt": attempt + 1})
                
                # Open URL connection
                req = urllib.request.Request(url, headers={
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) MineReal/1.0'
                })
                response = urllib.request.urlopen(req, timeout=self.timeout, context=ctx)
                
                # Get file size if available
                total_size = int(response.headers.get('Content-Length', 0))
                
                # Download with progress
                downloaded = 0
                start_time = time.time()
                last_emit_time = 0
                
                with open(dest_path, 'wb') as f:
                    while True:
                        chunk = response.read(self.chunk_size)
                        if not chunk:
                            break
                        
                        f.write(chunk)
                        downloaded += len(chunk)
                        
                        # Emit progress every 0.5 seconds
                        current_time = time.time()
                        if current_time - last_emit_time >= 0.5:
                            elapsed = current_time - start_time
                            speed = downloaded / elapsed if elapsed > 0 else 0
                            percent = int((downloaded / total_size) * 100) if total_size > 0 else 0
                            
                            emit({
                                "status": "progress",
                                "percent": percent,
                                "downloaded": downloaded,
                                "total": total_size,
                                "speed": format_speed(speed),
                                "elapsed": round(elapsed, 1)
                            })
                            last_emit_time = current_time
                
                # Download complete
                emit({
                    "status": "downloaded",
                    "path": str(dest_path),
                    "size": downloaded
                })
                
                # Extract if requested
                if extract and dest_path.suffix.lower() == '.zip':
                    self.extract_zip(dest_path, extract_to)
                
                emit({
                    "status": "complete",
                    "path": str(dest_path),
                    "size": downloaded
                })
                
                return True
                
            except (URLError, HTTPError) as e:
                emit({
                    "status": "retry",
                    "attempt": attempt + 1,
                    "max_retries": self.max_retries,
                    "error": str(e)
                })
                if attempt == self.max_retries - 1:
                    raise
                time.sleep(2 ** attempt)  # Exponential backoff
                
            except Exception as e:
                emit({"status": "error", "message": str(e)})
                raise
    
    def extract_zip(self, zip_path, extract_to=None):
        """Extract ZIP file with progress"""
        zip_path = Path(zip_path)
        
        if extract_to:
            extract_dir = Path(extract_to).resolve()
        else:
            extract_dir = zip_path.parent / zip_path.stem
        
        # Create temp extraction directory
        temp_dir = extract_dir.parent / f"{extract_dir.name}_tmp"
        
        emit({"status": "extracting", "path": str(zip_path)})
        
        try:
            # Extract to temp directory first
            with zipfile.ZipFile(zip_path, 'r') as zf:
                total_files = len(zf.namelist())
                
                for i, member in enumerate(zf.namelist()):
                    zf.extract(member, temp_dir)
                    
                    if i % 50 == 0:  # Emit progress every 50 files
                        percent = int((i / total_files) * 100)
                        emit({
                            "status": "extracting_progress",
                            "percent": percent,
                            "file": member
                        })
            
            # Find the root folder in extracted content
            contents = list(temp_dir.iterdir())
            if len(contents) == 1 and contents[0].is_dir():
                # Single folder inside ZIP, use its contents
                source_dir = contents[0]
            else:
                source_dir = temp_dir
            
            # Remove existing destination completely if exists
            if extract_dir.exists():
                emit({"status": "cleaning", "message": "Removing existing directory..."})
                # Try multiple times to remove - Windows can be slow to release locks
                for retry in range(3):
                    try:
                        shutil.rmtree(extract_dir)
                        break
                    except Exception as e:
                        emit({"status": "cleaning_retry", "attempt": retry + 1, "error": str(e)})
                        time.sleep(1)
            
            # Wait a moment for filesystem to catch up
            time.sleep(0.5)
            
            # Move or copy to final location
            try:
                emit({"status": "moving", "message": "Moving to final location..."})
                shutil.move(str(source_dir), str(extract_dir))
            except (PermissionError, OSError) as e:
                emit({"status": "fallback_copy", "message": f"Move failed ({e}), trying copy..."})
                # Fallback: copy with dirs_exist_ok (Python 3.8+)
                try:
                    shutil.copytree(str(source_dir), str(extract_dir), dirs_exist_ok=True)
                except TypeError:
                    # Python < 3.8 fallback
                    if extract_dir.exists():
                        shutil.rmtree(extract_dir, ignore_errors=True)
                        time.sleep(0.5)
                    shutil.copytree(str(source_dir), str(extract_dir))
                
                # Cleanup source
                try:
                    shutil.rmtree(str(source_dir), ignore_errors=True)
                except:
                    pass
            
            # Verify copy was successful
            java_exe = extract_dir / 'bin' / 'java.exe'
            if not java_exe.exists():
                # Check if it's nested one level deeper
                for subdir in extract_dir.iterdir():
                    nested_java = subdir / 'bin' / 'java.exe'
                    if nested_java.exists():
                        # Move nested contents up
                        emit({"status": "fixing_structure", "message": "Fixing folder structure..."})
                        for item in subdir.iterdir():
                            target = extract_dir / item.name
                            if target.exists():
                                if target.is_dir():
                                    shutil.rmtree(target)
                                else:
                                    target.unlink()
                            shutil.move(str(item), str(extract_dir))
                        subdir.rmdir()
                        break
            
            # Cleanup temp directory
            if temp_dir.exists():
                shutil.rmtree(temp_dir, ignore_errors=True)
            
            # Cleanup ZIP file
            try:
                zip_path.unlink()
            except:
                pass
            
            emit({
                "status": "extracted",
                "path": str(extract_dir)
            })
            
        except Exception as e:
            emit({"status": "error", "message": f"Extraction failed: {e}"})
            # Cleanup on error
            if temp_dir.exists():
                shutil.rmtree(temp_dir, ignore_errors=True)
            raise


def main():
    if len(sys.argv) < 3:
        emit({
            "status": "error",
            "message": "Usage: python downloader.py <url> <destination> [--extract] [--extract-to <path>]"
        })
        sys.exit(1)
    
    url = sys.argv[1]
    dest = sys.argv[2]
    
    extract = '--extract' in sys.argv
    extract_to = None
    
    if '--extract-to' in sys.argv:
        idx = sys.argv.index('--extract-to')
        if idx + 1 < len(sys.argv):
            extract_to = sys.argv[idx + 1]
            extract = True
    
    try:
        dm = DownloadManager()
        dm.download(url, dest, extract=extract, extract_to=extract_to)
        sys.exit(0)
    except Exception as e:
        emit({"status": "error", "message": str(e)})
        sys.exit(1)


if __name__ == '__main__':
    main()
