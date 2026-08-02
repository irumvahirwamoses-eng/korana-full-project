import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderArchive,
  Search,
  Upload,
  Download,
  Trash2,
  FileArchive,
  FolderUp,
  Tag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, uploadFile } from '../lib/api';
import { makeZip, humanFileList } from '../lib/upload';
import { Button, Card, EmptyState, Field, Input, Modal, Skeleton, cn } from '../components/ui';
import { formatBytes, timeAgo } from '../lib/format';

export default function Projects() {
  const { user } = useAuth();
  const toast = useToast();

  const [projects, setProjects] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');

  const [openForm, setOpenForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [picked, setPicked] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const canUpload = user?.effectiveRole === 'admin' || user?.effectiveRole === 'helper';

  const load = async () => {
    try {
      const d = await api.get('/projects');
      setProjects(d.projects);
      setCategories(d.categories);
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return projects.filter((p) => {
      if (cat && p.category !== cat) return false;
      if (!query) return true;
      return (
        p.title.toLowerCase().includes(query) ||
        (p.description || '').toLowerCase().includes(query) ||
        (p.category || '').toLowerCase().includes(query)
      );
    });
  }, [projects, q, cat]);

  const download = async (id) => {
    try {
      const res = await api.get(`/projects/${id}/download`);
      const a = document.createElement('a');
      a.href = res.url;
      a.download = res.name || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.push('Download started.', 'success');
      setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, download_count: p.download_count + 1 } : p)));
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const removeProject = async (p) => {
    if (!window.confirm(`Delete "${p.title}"?`)) return;
    try {
      await api.del('/projects/' + p.id);
      setProjects((prev) => prev.filter((x) => x.id !== p.id));
      toast.push('Project deleted.', 'success');
    } catch (e) {
      toast.push(e.message, 'error');
    }
  };

  const handlePick = (files) => {
    const list = Array.from(files || []);
    if (list.length > 0) setPicked(list);
  };

  const submit = async () => {
    if (!title.trim() || !picked) return;
    setUploading(true);
    setProgress(1);
    let file;
    try {
      file = await makeZip(picked);
    } catch {
      toast.push('Could not prepare the project folder.', 'error');
      setUploading(false);
      return;
    }
    if (!file) {
      toast.push('Choose a file or folder first.', 'error');
      setUploading(false);
      return;
    }
    const fd = new FormData();
    fd.append('title', title.trim());
    fd.append('category', category.trim());
    fd.append('description', description.trim());
    fd.append('file', file);
    try {
      await uploadFile('/projects', fd, (p) => setProgress(p));
      toast.push('Project published to the library.', 'success');
      setOpenForm(false);
      setTitle('');
      setCategory('');
      setDescription('');
      setPicked(null);
      setProgress(0);
      load();
    } catch (e) {
      toast.push(e.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Project library</h2>
          <p className="text-sm text-muted">
            Pre-built projects shared by helpers. Download any of them to use as a reference.
          </p>
        </div>
        {canUpload && (
          <Button onClick={() => setOpenForm(true)}>
            <Upload className="h-4 w-4" /> Upload project
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects…" className="pl-9" />
        </div>
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          className="h-10 rounded-lg border border-border-strong bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderArchive className="h-8 w-8" />}
            title="No projects found"
            hint={projects.length === 0 ? 'Helpers haven\u2019t uploaded any projects yet.' : 'Try a different search or category.'}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <Card key={p.id} className="flex flex-col p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <FileArchive className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{p.title}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                    <Tag className="h-3 w-3" />
                    {p.category || 'General'}
                  </p>
                </div>
              </div>

              {p.description && (
                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-2">{p.description}</p>
              )}

              <div className="mt-4 flex items-center gap-3 text-[11px] text-muted">
                <span>{formatBytes(p.size_bytes)}</span>
                <span>·</span>
                <span>{p.download_count} downloads</span>
              </div>
              <p className="mt-0.5 text-[11px] text-muted">
                by {p.uploaded_by_name || 'Helper'} · {timeAgo(p.created_at)}
              </p>

              <div className="mt-4 flex items-center gap-2 border-t pt-3">
                <Button size="sm" className="flex-1" onClick={() => download(p.id)}>
                  <Download className="h-3.5 w-3.5" /> Download
                </Button>
                {canUpload && (
                  <Button size="sm" variant="ghost" onClick={() => removeProject(p)} title="Delete">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={openForm}
        onClose={() => setOpenForm(false)}
        title="Upload a project"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpenForm(false)} disabled={uploading}>
              Cancel
            </Button>
            <Button onClick={submit} loading={uploading} disabled={!title.trim() || !picked || uploading}>
              {uploading ? `Uploading ${progress}%` : 'Publish project'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title *">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Student Management System" />
            </Field>
            <Field label="Category">
              <Input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. PHP · L5 · Database"
                list="project-categories"
              />
              <datalist id="project-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          </div>
          <Field label="Description">
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this project cover? What to look out for."
            />
          </Field>

          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handlePick(e.dataTransfer.files);
            }}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition',
              dragOver ? 'border-accent bg-accent-soft/40' : 'border-border-strong hover:border-accent/50 hover:bg-surface-2'
            )}
          >
            <FolderUp className={cn('h-8 w-8', dragOver ? 'text-accent' : 'text-muted')} />
            {picked ? (
              <>
                <p className="text-sm font-medium text-ink">{humanFileList(picked)}</p>
                <p className="text-xs text-muted">Drop another file or folder to replace it.</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-ink">Drop a project folder here</p>
                <p className="text-xs text-muted">or click to choose a folder or a .zip file. Folders are zipped automatically.</p>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => folderInputRef.current?.click()}>
              <FolderUp className="h-3.5 w-3.5" /> Choose folder
            </Button>
            <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
              <FileArchive className="h-3.5 w-3.5" /> Choose .zip file
            </Button>
          </div>

          <input ref={fileInputRef} type="file" accept=".zip,.rar,.7z" className="hidden" onChange={(e) => handlePick(e.target.files)} />
          <input
            ref={folderInputRef}
            type="file"
            webkitdirectory=""
            multiple
            className="hidden"
            onChange={(e) => handlePick(e.target.files)}
          />

          {progress > 0 && uploading && (
            <div>
              <div className="h-1.5 overflow-hidden rounded-full bg-border">
                <div className="h-full bg-accent transition-all" style={{ width: progress + '%' }} />
              </div>
              <p className="mt-1 text-xs text-muted">Uploading… {progress}%</p>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
