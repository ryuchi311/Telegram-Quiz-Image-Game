import React, { useEffect, useRef, useState } from 'react';

export default function PuzzlesTab({ notify }) {
  const [puzzles, setPuzzles] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [queue, setQueue] = useState([]); // [{ id, file, preview, title }]
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [editing, setEditing] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const fileRef = useRef(null);

  async function loadPuzzles() {
    const res = await fetch('/api/images');
    const data = await res.json();
    setPuzzles(Array.isArray(data.images) ? [...data.images].reverse() : []);
  }

  useEffect(() => {
    loadPuzzles();
  }, []);

  function addFilesToQueue(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const newItems = files.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      preview: URL.createObjectURL(file),
      title: file.name.replace(/\.[^/.]+$/, '')
    }));
    setQueue((prev) => [...prev, ...newItems]);
  }

  function removeFromQueue(id) {
    setQueue((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target?.preview) URL.revokeObjectURL(target.preview);
      return prev.filter((x) => x.id !== id);
    });
  }

  function clearQueue() {
    queue.forEach((x) => x.preview && URL.revokeObjectURL(x.preview));
    setQueue([]);
    if (fileRef.current) fileRef.current.value = '';
  }

  function updateQueueTitle(id, val) {
    setQueue((prev) => prev.map((x) => (x.id === id ? { ...x, title: val } : x)));
  }

  async function handleBatchUpload() {
    if (queue.length === 0) return notify('Please choose at least one image first', 'danger');
    setUploading(true);
    let successCount = 0;

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      setUploadProgress(`Uploading ${i + 1} of ${queue.length}...`);
      const fd = new FormData();
      fd.append('image', item.file);
      fd.append('title', item.title || '');
      try {
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const data = await res.json().catch(() => ({ ok: false }));
        if (data.ok) successCount++;
      } catch {
        // continue with remaining files
      }
    }

    setUploading(false);
    setUploadProgress('');
    if (successCount > 0) {
      notify(`Uploaded ${successCount} of ${queue.length} puzzle(s)!`, 'success');
      clearQueue();
      loadPuzzles();
    } else {
      notify('Upload failed. Please try again.', 'danger');
    }
  }

  async function handleRename() {
    if (!editing) return;
    const res = await fetch('/api/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: editing.file, new_title: editTitle })
    });
    const data = await res.json();
    if (data.ok) {
      notify('Answer updated!', 'success');
      setEditing(null);
      loadPuzzles();
    } else {
      notify(data.msg || 'Update failed', 'danger');
    }
  }

  async function handleDelete(filesToDelete) {
    const res = await fetch('/api/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: filesToDelete })
    });
    const data = await res.json();
    if (data.ok) {
      notify(`Deleted ${filesToDelete.length} puzzle(s)`, 'success');
      setSelected((prev) => {
        const next = new Set(prev);
        filesToDelete.forEach((f) => next.delete(f));
        return next;
      });
      loadPuzzles();
    } else {
      notify(data.msg || 'Delete failed', 'danger');
    }
  }

  const filtered = puzzles.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (p.title || '').toLowerCase().includes(q) || p.file.toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Add Puzzles (Single or Batch Upload)</h2>
            <div className="card-subtitle">
              Select or drag multiple images at once. Each file name is auto-filled as the answer (you can edit any of them before uploading).
            </div>
          </div>
          {queue.length > 0 && (
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button className="btn" onClick={clearQueue} disabled={uploading}>Clear All</button>
              <button className="btn btn-primary" onClick={handleBatchUpload} disabled={uploading}>
                {uploading ? uploadProgress : `⬆ Upload ${queue.length} Puzzle${queue.length > 1 ? 's' : ''}`}
              </button>
            </div>
          )}
        </div>

        <div
          className="dropzone"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) addFilesToQueue(e.dataTransfer.files);
          }}
        >
          <div style={{ fontSize: '2rem', marginBottom: '0.35rem' }}>📤</div>
          <div style={{ fontWeight: 700 }}>Click to choose images or drag & drop multiple pictures here</div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            Supports JPG, PNG, GIF · You can select as many images as you want at once
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) addFilesToQueue(e.target.files);
            e.target.value = '';
          }}
        />

        {queue.length > 0 && (
          <div style={{ marginTop: '1.25rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.9rem' }}>
            {queue.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: '0.75rem',
                  background: 'var(--surface-soft)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.55rem'
                }}
              >
                <div style={{ position: 'relative', height: 110, borderRadius: 8, overflow: 'hidden', background: '#e2e8f0' }}>
                  <img src={item.preview} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <button
                    type="button"
                    onClick={() => removeFromQueue(item.id)}
                    disabled={uploading}
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      border: 'none',
                      background: 'rgba(15,23,42,0.7)',
                      color: '#fff',
                      cursor: 'pointer',
                      fontSize: '0.75rem'
                    }}
                    title="Remove from batch"
                  >
                    ✕
                  </button>
                </div>
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => updateQueueTitle(item.id, e.target.value)}
                  placeholder="Correct answer..."
                  disabled={uploading}
                  style={{ padding: '0.45rem 0.65rem', fontSize: '0.88rem' }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Your Puzzles ({puzzles.length})</h2>
            <div className="card-subtitle">Edit answers or select puzzles to remove them.</div>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search puzzles..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 220 }}
            />
            {selected.size > 0 && (
              <button className="btn btn-danger" onClick={() => handleDelete(Array.from(selected))}>
                🗑️ Delete Selected ({selected.size})
              </button>
            )}
          </div>
        </div>

        <div className="gallery">
          {filtered.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
              No puzzles found. Upload your first picture above!
            </div>
          ) : (
            filtered.map((p) => {
              const isSel = selected.has(p.file);
              return (
                <div key={p.file} className={`puzzle-card ${isSel ? 'selected' : ''}`}>
                  <input
                    type="checkbox"
                    className="puzzle-select"
                    checked={isSel}
                    onChange={(e) => {
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(p.file);
                        else next.delete(p.file);
                        return next;
                      });
                    }}
                  />
                  <div className="puzzle-thumb-wrap">
                    <img className="puzzle-thumb" src={`/images/${encodeURIComponent(p.file)}`} alt={p.title} loading="lazy" />
                  </div>
                  <div className="puzzle-body">
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        Correct Answer
                      </div>
                      <div className="puzzle-title" title={p.title}>{p.title}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                      <button
                        className="btn btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => {
                          setEditing(p);
                          setEditTitle(p.title || '');
                        }}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        className="btn btn-sm btn-danger-soft"
                        style={{ flex: 1 }}
                        onClick={() => handleDelete([p.file])}
                      >
                        🗑️ Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">Edit Puzzle Answer</div>
            <div className="modal-body">
              <label className="field-label">Correct Answer</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleRename()}
                autoFocus
              />
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleRename}>Save Answer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
