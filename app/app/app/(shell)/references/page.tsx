'use client'

import { useState } from 'react'
import { trpc } from '../../../lib/trpc'

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export default function ReferencesPage() {
  const { data: references, isLoading, error, refetch } = trpc.reference.list.useQuery()
  const fetchTitle    = trpc.reference.fetchTitle.useMutation()
  const create        = trpc.reference.create.useMutation({ onSuccess: () => { refetch(); setUrl(''); setTitle(''); setAdding(false) } })
  const update        = trpc.reference.update.useMutation({ onSuccess: () => { refetch(); setEditingUid(null) } })
  const setActioned   = trpc.reference.setActioned.useMutation({ onSuccess: () => refetch() })
  const deleteRef     = trpc.reference.delete.useMutation({ onSuccess: () => refetch() })
  const attachPdf     = trpc.reference.attachPdf.useMutation({ onSuccess: () => refetch() })
  const removePdf     = trpc.reference.removePdf.useMutation({ onSuccess: () => refetch() })
  const extractPhotosFromPdf = trpc.reference.extractPhotosFromPdf.useMutation({ onSuccess: () => refetch() })
  const extractPhotosFromUrl = trpc.reference.extractPhotosFromUrl.useMutation({ onSuccess: () => refetch() })
  const removePhoto          = trpc.reference.removePhoto.useMutation({ onSuccess: () => refetch() })

  const [adding, setAdding]       = useState(false)
  const [url, setUrl]             = useState('')
  const [title, setTitle]         = useState('')

  const [editingUid, setEditingUid]     = useState<string | null>(null)
  const [editTitle, setEditTitle]       = useState('')
  const [pdfUploading, setPdfUploading] = useState(false)

  async function handleUrlBlur() {
    if (!url.trim() || title) return
    const result = await fetchTitle.mutateAsync({ sourceUrl: url.trim() })
    if (result.title) setTitle(result.title)
  }

  function handleCancel() {
    setAdding(false)
    setUrl('')
    setTitle('')
    fetchTitle.reset()
    create.reset()
  }

  function startEdit(ref: { external_uid: string; title: string | null }) {
    setEditingUid(ref.external_uid)
    setEditTitle(ref.title ?? '')
    fetchTitle.reset()
    update.reset()
  }

  async function handleExtractTitle(refUrl: string) {
    const result = await fetchTitle.mutateAsync({ sourceUrl: refUrl })
    if (result.title) setEditTitle(result.title)
  }

  async function handlePdfUpload(externalUid: string, file: File) {
    setPdfUploading(true)
    try {
      const pdfBase64 = await fileToBase64(file)
      await attachPdf.mutateAsync({ externalUid, pdfFilename: file.name, pdfBase64 })
    } finally {
      setPdfUploading(false)
    }
  }

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-xl font-semibold text-ink">References</h1>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="rounded-lg bg-surface-inverse px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
          >
            + Add reference
          </button>
        )}
      </div>

      {adding && (
        <div className="mb-6 p-4 rounded-lg border border-line space-y-3">
          <div>
            <label className="block text-xs text-ink-muted mb-1">URL</label>
            <input
              autoFocus
              type="url"
              value={url}
              onChange={e => setUrl(e.target.value)}
              onBlur={handleUrlBlur}
              placeholder="https://…"
              className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring w-full"
              data-1p-ignore autoComplete="off"
            />
          </div>
          <div>
            <label className="block text-xs text-ink-muted mb-1">
              Title {fetchTitle.isPending && <span className="text-ink-subtle">Fetching…</span>}
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Recipe title"
              className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring w-full"
              data-1p-ignore autoComplete="off"
            />
          </div>
          {create.error && <p className="text-xs text-danger-ink">{create.error.message}</p>}
          <div className="flex items-center gap-3">
            <button
              onClick={() => create.mutate({ sourceUrl: url.trim(), title: title.trim() || undefined })}
              disabled={create.isPending || !url.trim()}
              className="rounded-lg bg-surface-inverse px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {create.isPending ? 'Saving…' : 'Save'}
            </button>
            <button onClick={handleCancel} className="text-sm text-ink-subtle hover:text-ink-secondary">Cancel</button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-ink-subtle text-sm">Loading…</p>
      ) : error ? (
        <p className="text-sm text-ink-muted">Service temporarily unavailable. Please try again shortly.</p>
      ) : !references?.length ? (
        <div className="text-center py-20">
          <p className="text-ink-subtle text-sm">No references yet.</p>
        </div>
      ) : (
        <div className="divide-y divide-line-subtle">
          {references.map(ref => (
            <div key={ref.external_uid} className={`py-4 ${ref.actioned_at ? 'opacity-50' : ''}`}>
              {editingUid === ref.external_uid ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-xs text-ink-subtle truncate mb-1">{ref.url}</p>
                    <div className="flex items-center gap-2">
                      <input
                        autoFocus
                        type="text"
                        value={editTitle}
                        onChange={e => setEditTitle(e.target.value)}
                        placeholder="Recipe title"
                        className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ring flex-1"
                        data-1p-ignore autoComplete="off"
                      />
                      <button
                        onClick={() => handleExtractTitle(ref.url ?? '')}
                        disabled={fetchTitle.isPending || !ref.url}
                        className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink-muted hover:text-ink hover:border-zinc-400 disabled:opacity-50 shrink-0"
                      >
                        {fetchTitle.isPending ? 'Fetching…' : 'Extract title'}
                      </button>
                      <button
                        onClick={() => extractPhotosFromUrl.mutate({ externalUid: ref.external_uid })}
                        disabled={extractPhotosFromUrl.isPending || !ref.url}
                        className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink-muted hover:text-ink hover:border-zinc-400 disabled:opacity-50 shrink-0"
                      >
                        {extractPhotosFromUrl.isPending ? 'Extracting…' : 'Extract photos'}
                      </button>
                    </div>
                    {fetchTitle.isSuccess && !fetchTitle.data.title && (
                      <p className="text-xs text-ink-subtle mt-1">Could not extract a title from this URL.</p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted mb-1">PDF</p>
                    {ref.pdf_filename ? (
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-ink-secondary">{ref.pdf_filename}</span>
                        <button
                          onClick={() => extractPhotosFromPdf.mutate({ externalUid: ref.external_uid })}
                          disabled={extractPhotosFromPdf.isPending}
                          className="rounded-lg border border-line px-3 py-1 text-xs text-ink-muted hover:text-ink hover:border-zinc-400 disabled:opacity-50 shrink-0"
                        >
                          {extractPhotosFromPdf.isPending ? 'Extracting…' : 'Extract photos'}
                        </button>
                        <button
                          onClick={() => removePdf.mutate({ externalUid: ref.external_uid })}
                          disabled={removePdf.isPending}
                          className="text-xs text-ink-subtle hover:text-danger-ink disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <label className={`cursor-pointer text-xs text-ink-subtle hover:text-ink ${pdfUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                        {pdfUploading ? 'Uploading…' : 'Upload PDF'}
                        <input
                          type="file"
                          accept="application/pdf"
                          className="hidden"
                          onChange={e => { const f = e.target.files?.[0]; if (f) handlePdfUpload(ref.external_uid, f) }}
                        />
                      </label>
                    )}
                  </div>
                  {ref.photos && ref.photos.length > 0 && (
                    <div>
                      <p className="text-xs text-ink-muted mb-1">Photos</p>
                      <div className="flex gap-2 flex-wrap">
                        {ref.photos.map((p) => (
                          <div key={p.id} className="relative group/photo">
                            <img src={p.url} alt="" className="h-16 w-16 object-cover rounded border border-line" onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
                            <button
                              onClick={() => removePhoto.mutate({ photoId: p.id })}
                              disabled={removePhoto.isPending}
                              className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-surface-inverse text-white text-xs leading-none flex items-center justify-center opacity-0 group-hover/photo:opacity-100 transition-opacity disabled:opacity-50"
                            >✕</button>
                            {p.credit && (
                              <p className="text-xs text-ink-faint mt-1 max-w-16 truncate" title={p.credit}>{p.credit}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {update.error && <p className="text-xs text-danger-ink">{update.error.message}</p>}
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => update.mutate({ externalUid: ref.external_uid, title: editTitle.trim() || null })}
                      disabled={update.isPending}
                      className="rounded-lg bg-surface-inverse px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                    >
                      {update.isPending ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      onClick={() => setEditingUid(null)}
                      className="text-sm text-ink-subtle hover:text-ink-secondary"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-4 group">
                  {ref.photos && ref.photos.length > 0 ? (
                    <img
                      src={(ref.photos.find(p => p.is_primary) ?? ref.photos[0]).url}
                      alt=""
                      className="h-12 w-12 object-cover rounded shrink-0"
                      onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                    />
                  ) : (
                    <div className="h-12 w-12 shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <a
                      href={ref.url ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`text-sm font-medium hover:underline block truncate ${ref.actioned_at ? 'line-through text-ink-subtle' : 'text-ink'}`}
                    >
                      {ref.title || ref.url}
                    </a>
                    {ref.title && (
                      <p className="text-xs text-ink-subtle truncate mt-0.5">{ref.url}</p>
                    )}
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-xs text-ink-faint">{new Date(ref.created_at).toLocaleDateString()}</p>
                      {ref.pdf_filename && (
                        <a
                          href={`/api/reference/${ref.external_uid}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-ink-subtle bg-surface-raised rounded px-1.5 py-0.5 hover:bg-surface-hover"
                        >PDF</a>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => startEdit(ref)}
                      className="text-xs text-ink-subtle hover:text-ink"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => setActioned.mutate({ externalUid: ref.external_uid, actioned: !ref.actioned_at })}
                      disabled={setActioned.isPending}
                      className="text-xs text-ink-subtle hover:text-ink disabled:opacity-50"
                    >
                      {ref.actioned_at ? 'Unmark' : 'Done'}
                    </button>
                    <button
                      onClick={() => deleteRef.mutate({ externalUid: ref.external_uid })}
                      disabled={deleteRef.isPending}
                      className="text-xs text-ink-faint hover:text-danger-ink disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
