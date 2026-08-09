import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Folder,
  FolderOpen,
  FileText,
  FilePlus2,
  FolderPlus,
  Trash2,
  Save,
  Play,
  Loader2,
  ChevronRight,
  ChevronDown,
  File,
  Image as ImageIcon,
  X,
  Upload,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getToken } from '../lib/api';
import { makeZip } from '../lib/upload';
import { Button, EmptyState, Spinner, cn } from '../components/ui';

function extOf(p) {
  const i = p.lastIndexOf('.');
  return i >= 0 ? p.slice(i + 1).toLowerCase() : '';
}

const BINARY_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'bmp', 'woff', 'woff2', 'ttf', 'zip', 'pdf', 'mp3', 'mp4']);

function isBinaryPath(p) {
  return BINARY_EXTS.has(extOf(p));
}

function IconFor({ node }) {
  const ext = extOf(node.name || node.path);
  const cls = 'h-4 w-4 shrink-0';
  if (node.type === 'folder') return <Folder className={cn(cls, 'text-warning')} />;
  if (ext === 'html' || ext === 'htm') return <File className={cn(cls, 'text-admin')} />;
  if (ext === 'js' || ext === 'mjs') return <File className={cn(cls, 'text-helper')} />;
  if (ext === 'py') return <File className={cn(cls, 'text-warning')} />;
  if (ext === 'css') return <File className={cn(cls, 'text-accent')} />;
  if (ext === 'json') return <File className={cn(cls, 'text-muted')} />;
  if (BINARY_EXTS.has(ext)) return <ImageIcon className={cn(cls, 'text-accent')} />;
  return <FileText className={cn(cls, 'text-muted')} />;
}

const previewToken = () => `?token=${encodeURIComponent(getToken() || '')}`;

function buildTree(files) {
  const map = new Map();
  const roots = [];
  for (const f of files) {
    const parts = f.path.split('/');
    let cur = null;
    let path = '';
    for (let i = 0; i < parts.length; i++) {
      const isLast = i === parts.length - 1;
      path = path ? path + '/' + parts[i] : parts[i];
      const key = path;
      if (!map.has(key)) {
        const node = { name: parts[i], path: key, type: isLast ? f.type : 'folder', children: [] };
        map.set(key, node);
        if (cur) cur.children.push(node);
        else roots.push(node);
      }
      cur = map.get(key);
    }
  }
  return roots;
}

export default function CodeLab() {
  const { user } = useAuth();
  const toast = useToast();

  const [workspaces, setWorkspaces] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [active, setActive] = useState(null);
  const [treeFiles, setTreeFiles] = useState([]);
  const [selected, setSelected] = useState(null);
  const [content, setContent] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const [dirty, setDirty] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewSrc, setPreviewSrc] = useState(null);
  const [imgData, setImgData] = useState(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const folderRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const d = await api.get('/workspace');
      setWorkspaces(d.workspaces || []);
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setListLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const loadTree = useCallback(
    async (name) => {
      const d = await api.get(`/workspace/${encodeURIComponent(name)}/tree`);
      setTreeFiles(d.files || []);
      return d.files || [];
    },
    []
  );

  const openWorkspace = async (name) => {
    setActive(name);
    setSelected(null);
    setContent('');
    setSavedContent('');
    setImgData(null);
    setPreviewSrc(null);
    try {
      await loadTree(name);
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const createWS = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      await api.post('/workspace', { name });
      toast.push('Workspace created.', 'success');
      setNewName('');
      await load();
      await openWorkspace(name);
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const deleteWS = async (name) => {
    if (!window.confirm(`Delete workspace "${name}" and all its files?`)) return;
    try {
      await api.del(`/workspace/${encodeURIComponent(name)}`);
      if (active === name) {
        setActive(null);
        setTreeFiles([]);
        setSelected(null);
        setPreviewSrc(null);
      }
      await load();
      toast.push('Workspace deleted.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const openFile = async (path) => {
    setSelected(path);
    setLoadingFile(true);
    setImgData(null);
    setPreviewSrc(null);
    try {
      const d = await api.get(`/workspace/${encodeURIComponent(active)}/file?path=${encodeURIComponent(path)}`);
      if (d.isImage) {
        setImgData(d.content);
        setContent('');
        setSavedContent('');
      } else {
        setContent(d.content || '');
        setSavedContent(d.content || '');
      }
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setLoadingFile(false);
    }
  };

  const save = async () => {
    if (!active || !selected) return;
    setSaving(true);
    try {
      await api.put(`/workspace/${encodeURIComponent(active)}/file`, { path: selected, content });
      setSavedContent(content);
      setDirty(false);
      toast.push('Saved.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const createNode = async (kind) => {
    const name = window.prompt(kind === 'folder' ? 'New folder name:' : 'New file name:');
    if (!name) return;
    const base = selected ? selected.replace(/\/[^/]+$/, '') : '';
    const full = base ? `${base}/${name}` : name;
    try {
      await api.post(`/workspace/${encodeURIComponent(active)}/file`, { path: full, kind, content: '' });
      toast.push(kind === 'folder' ? 'Folder created.' : 'File created.', 'success');
      await loadTree(active);
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const delNode = async (path) => {
    if (!window.confirm(`Delete "${path}"?`)) return;
    try {
      await api.post(`/workspace/${encodeURIComponent(active)}/delete`, { path });
      if (selected && selected.startsWith(path)) {
        setSelected(null);
        setContent('');
        setSavedContent('');
        setImgData(null);
      }
      await loadTree(active);
      toast.push('Deleted.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const handleImport = async (list) => {
    const arr = Array.from(list || []);
    if (arr.length === 0) return;
    setImporting(true);
    try {
      const zip = await makeZip(arr);
      if (!zip) throw new Error('Could not zip the folder.');
      const JSZip = (await import('jszip')).default;
      const zipData = await JSZip.loadAsync(zip);
      const files = [];
      for (const [name, entry] of Object.entries(zipData.files || {})) {
        if (entry.dir) continue;
        const parts = name.split('/').filter(Boolean);
        if (parts.length === 0) continue;
        if (parts.some((p) => p === '..')) continue;
        const rel = parts.join('/');
        const last = parts[parts.length - 1];
        if (last.startsWith('.')) continue;
        if (isBinaryPath(rel)) {
          const binary = await entry.async('base64');
          files.push({ path: rel, binary });
        } else {
          const text = await entry.async('string');
          files.push({ path: rel, content: text });
        }
      }
      if (files.length === 0) throw new Error('No readable files in that folder.');
      if (!active) {
        const name = (zip.name.replace(/\.zip$/i, '').split('/')[0] || 'my-project').replace(/[\\/:*?"<>|]/g, '_');
        const created = await api.post('/workspace', { name });
        await api.post(`/workspace/${encodeURIComponent(created.name)}/import`, { files, merge: false });
        await load();
        await openWorkspace(created.name);
      } else {
        toast.push('Merging files…', 'info', 2000);
        await api.post(`/workspace/${encodeURIComponent(active)}/import`, { files, merge: true });
        await loadTree(active);
      }
      toast.push('Imported.', 'success');
    } catch (e) {
      toast.push(e.message || 'Import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const tree = buildTree(treeFiles);

  return (
    <div className="-mx-3 -my-5 flex h-[calc(100dvh-7.5rem)] gap-0 sm:-mx-6 lg:h-[calc(100dvh-3.5rem)]">
      {/* Left: workspaces + file tree */}
      <div className="flex w-60 shrink-0 flex-col border-r bg-surface md:w-64">
        <div className="border-b px-4 py-3">
          <p className="text-sm font-semibold text-ink">CodeLab</p>
          <p className="text-[11px] text-muted">Your project folders</p>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {listLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : active ? (
            <div>
              <button
                onClick={() => {
                  setActive(null);
                  setTreeFiles([]);
                  setSelected(null);
                  setPreviewSrc(null);
                }}
                className="mb-2 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> All workspaces
              </button>
              <TreeView tree={tree} selected={selected} onFile={openFile} onDelete={delNode} />
            </div>
          ) : (
            <div className="space-y-2">
              {workspaces.length === 0 ? (
                <p className="px-2 py-4 text-center text-xs text-muted">
                  No workspaces yet. Create one or import a folder below.
                </p>
              ) : (
                workspaces.map((w) => (
                  <div key={w.name} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                    <button
                      onClick={() => openWorkspace(w.name)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <Folder className="h-4 w-4 shrink-0 text-warning" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink">{w.name}</span>
                        <span className="block text-[10px] text-muted">{w.file_count || 0} files</span>
                      </span>
                    </button>
                    <button onClick={() => deleteWS(w.name)} className="text-muted hover:text-danger" title="Delete workspace">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="space-y-2 border-t p-3">
          {active ? (
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" onClick={() => createNode('file')} title="New file">
                <FilePlus2 className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => createNode('folder')} title="New folder">
                <FolderPlus className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => folderRef.current?.click()} title="Import a folder into this workspace">
                <Upload className="h-4 w-4" />
              </Button>
              <span className="text-[10px] text-muted">Import merges files</span>
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="New workspace name"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-border-strong bg-surface-2 px-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
                <Button size="sm" onClick={createWS} loading={creating} disabled={!newName.trim()}>
                  Create
                </Button>
              </div>
              <Button size="sm" variant="secondary" className="w-full" onClick={() => folderRef.current?.click()} loading={importing}>
                <FolderOpen className="h-4 w-4" /> Import a folder
              </Button>
            </>
          )}
          <input
            ref={folderRef}
            type="file"
            webkitdirectory=""
            multiple
            className="hidden"
            onChange={(e) => handleImport(e.target.files)}
          />
        </div>
      </div>

      {/* Editor */}
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {selected ? (
              <>
                <FileText className="h-4 w-4 shrink-0 text-accent" />
                <span className="truncate text-sm font-medium text-ink">{selected}</span>
                {dirty && <span className="text-xs font-bold text-warning">•</span>}
              </>
            ) : (
              <span className="truncate text-sm text-muted">
                {active ? 'Select a file to edit.' : 'Open a workspace or import a project folder to start coding.'}
              </span>
            )}
          </div>
          {active && (
            <Button
              size="sm"
              variant="outlineAccent"
              onClick={() => setPreviewSrc(`/api/workspace/preview/${encodeURIComponent(active)}${previewToken()}`)}
            >
              <Play className="h-3.5 w-3.5" /> Preview
            </Button>
          )}
          {selected && !imgData && (
            <Button size="sm" onClick={save} loading={saving} disabled={!dirty}>
              <Save className="h-3.5 w-3.5" /> Save
            </Button>
          )}
        </div>

        <div className="flex-1 overflow-hidden">
          {loadingFile ? (
            <div className="flex h-full items-center justify-center">
              <Spinner />
            </div>
          ) : imgData ? (
            <div className="flex h-full items-center justify-center bg-ink/95 p-4">
              <img src={`data:image/png;base64,${imgData}`} alt={selected} className="max-h-full max-w-full rounded-lg" />
            </div>
          ) : selected ? (
            <textarea
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setDirty(e.target.value !== savedContent);
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                  e.preventDefault();
                  save();
                }
              }}
              spellCheck={false}
              className="h-full w-full resize-none bg-[#0b1020] p-4 font-mono text-[13px] leading-relaxed text-[#dbe4ff] outline-none"
              placeholder="Write your code here…  (Ctrl+S to save)"
            />
          ) : (
            <div className="flex h-full items-center justify-center p-6">
              <EmptyState
                icon={<FolderOpen className="h-10 w-10" />}
                title={active ? 'Pick a file' : 'No workspace open'}
                hint={active ? 'Open a file from the tree, or create/import one.' : 'Create a workspace or import a folder to start coding.'}
              />
            </div>
          )}
        </div>

        {previewSrc && (
          <div className="flex h-[42%] min-h-40 flex-col border-t">
            <div className="flex items-center justify-between border-b bg-surface-2 px-3 py-1.5">
              <p className="text-xs font-medium text-muted">Preview — index.html</p>
              <button onClick={() => setPreviewSrc(null)} className="text-muted hover:text-ink" title="Close preview">
                <X className="h-4 w-4" />
              </button>
            </div>
            <iframe
              src={previewSrc}
              title="preview"
              className="flex-1 bg-white"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          </div>
        )}
      </div>
    </div>
  );
}

function TreeItem({ node, depth, selected, onFile, onDelete, expanded, onToggle }) {
  const isFolder = node.type === 'folder';
  const pad = 8 + depth * 14;
  if (isFolder) {
    const open = expanded.has(node.path);
    return (
      <div>
        <button
          onClick={() => onToggle(node.path)}
          className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
          style={{ paddingLeft: pad }}
        >
          {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />}
          <Folder className="h-4 w-4 shrink-0 text-warning" />
          <span className="truncate">{node.name}</span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(node.path);
            }}
            className="ml-auto shrink-0 text-muted opacity-0 hover:text-danger group-hover:opacity-100"
            title="Delete"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </button>
        {open &&
          node.children.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              selected={selected}
              onFile={onFile}
              onDelete={onDelete}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
      </div>
    );
  }
  return (
    <button
      onClick={() => onFile(node.path)}
      className={cn(
        'flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm',
        selected === node.path ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-surface-2'
      )}
      style={{ paddingLeft: pad + 12 }}
    >
      <IconFor node={node} />
      <span className="truncate">{node.name}</span>
    </button>
  );
}

function TreeView({ tree, selected, onFile, onDelete }) {
  const [expanded, setExpanded] = useState(() => {
    const s = new Set();
    const walk = (nodes) => nodes.forEach((n) => {
      if (n.type === 'folder') {
        s.add(n.path);
        walk(n.children);
      }
    });
    walk(tree);
    return s;
  });

  useEffect(() => {
    const s = new Set();
    const walk = (nodes) => nodes.forEach((n) => {
      if (n.type === 'folder') {
        s.add(n.path);
        walk(n.children);
      }
    });
    walk(tree);
    setExpanded(s);
  }, [tree]);

  const toggle = (path) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(path) ? next.delete(path) : next.add(path);
      return next;
    });

  return (
    <div className="space-y-0.5">
      {tree.map((node) => (
        <TreeItem
          key={node.path}
          node={node}
          depth={0}
          selected={selected}
          onFile={onFile}
          onDelete={onDelete}
          expanded={expanded}
          onToggle={toggle}
        />
      ))}
    </div>
  );
}