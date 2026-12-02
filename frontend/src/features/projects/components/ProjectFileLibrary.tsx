import type { Project } from '@/features/projects/types/project.types'
import type { AssetSummary } from '@/features/projects/types/file.types'
import type { Paged } from '@/shared/types/common.types'
import { useData } from '@/services/api/resourceApi'
import { ConfirmDialog } from '@/shared/components/Feedback'
import { Modal } from '@/shared/components/Modal'
import {
  Badge,
  Empty,
  ErrorNotice,
  QueryState,
} from '@/shared/components/ProductUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { formatBytes } from '@/shared/utils/domain'
import { downloadFile } from '@/shared/utils/download'
import { useState } from 'react'
import { Link } from 'react-router'
import { Download, Eye, FileText, Image, Trash2 } from 'lucide-react'

interface Entry {
  asset: AssetSummary
  itemLabel: string
  canRemove: boolean
}

export function ProjectFileLibrary({
  root,
  project,
}: {
  root: string
  project: Project
}) {
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [state, setState] = useState('all')
  const [remove, setRemove] = useState<Entry | null>(null)
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(
    null,
  )
  const [error, setError] = useState('')
  const filters = new URLSearchParams({
    page: String(page),
    size: '25',
    search,
    type,
    state,
  })
  const query = useData<Paged<Entry>>(`${root}/assets?${filters}`, {
    pollingInterval: 15000,
  })
  const q = {
    ...query,
    data: query.currentData as Paged<Entry> | undefined,
    isLoading: query.isFetching && !query.currentData,
  }
  const command = useCommand()
  async function open(entry: Entry, image = false) {
    setError('')
    const result = await command.run<{ url: string }>(
      `${root}/assets/${entry.asset.id}/download`,
      {
        variant: image
          ? 'THUMBNAIL'
          : entry.asset.availableVariants.includes('WORKING')
            ? 'WORKING'
            : 'ORIGINAL',
      },
    )
    if (!result) return
    if (image) setPreview({ url: result.url, name: entry.asset.originalName })
    else
      try {
        await downloadFile(result.url, entry.asset.originalName)
      } catch {
        setError('The file could not be downloaded. Try again.')
      }
  }
  return (
    <section className="panel stack-form" aria-label="Project files">
      <h2>Project files</h2>
      <p className="subtle">Files submitted by your clients.</p>
      <div className="project-filter-bar">
        <label className="project-filter-search">
          <span>Search files</span>
          <input
            type="search"
            aria-label="Search project files"
            placeholder="Search files by name"
            maxLength={250}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
          />
        </label>
        <label>
          <span>File type</span>
          <select
            aria-label="File type"
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setPage(0)
            }}
          >
            <option value="all">All types</option>
            <option value="image">Images</option>
            <option value="document">Documents</option>
          </select>
        </label>
        <label>
          <span>Status</span>
          <select
            aria-label="File status"
            value={state}
            onChange={(e) => {
              setState(e.target.value)
              setPage(0)
            }}
          >
            <option value="all">All statuses</option>
            {[
              'READY',
              'PROCESSING',
              'UPLOADED',
              'RESERVED',
              'FAILED',
              'REJECTED',
            ].map((value) => (
              <option key={value} value={value}>
                {value === 'RESERVED'
                  ? 'Waiting for upload'
                  : value.charAt(0) + value.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        {(search || type !== 'all' || state !== 'all') && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setSearch('')
              setType('all')
              setState('all')
              setPage(0)
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <QueryState query={q}>
        {q.data?.data.length ? (
          <ul className="project-file-results">
            {q.data.data.map((entry) => (
              <li key={entry.asset.id} className="project-file-entry">
                <div className="project-file-identity">
                  <span className="project-file-icon">
                    {entry.asset.contentType?.startsWith('image/') ? (
                      <Image size={20} aria-hidden="true" />
                    ) : (
                      <FileText size={20} aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <strong>{entry.asset.originalName}</strong>
                    <p>
                      <Link
                        className="text-link"
                        to={'?tab=checklist&item=' + entry.asset.itemId}
                      >
                        {entry.itemLabel}
                      </Link>{' '}
                      · {formatBytes(entry.asset.sourceBytes)}
                    </p>
                  </div>
                </div>
                <span className="project-file-status">
                  <Badge>
                    {entry.asset.state === 'RESERVED'
                      ? 'Waiting for upload'
                      : entry.asset.state.charAt(0) +
                        entry.asset.state.slice(1).toLowerCase()}
                  </Badge>
                </span>
                <div className="project-file-actions">
                  {entry.asset.availableVariants.includes('THUMBNAIL') && (
                    <button
                      type="button"
                      className="project-file-action"
                      aria-label="Preview image"
                      title="Preview image"
                      disabled={
                        entry.asset.state !== 'READY' || command.pending
                      }
                      onClick={() => void open(entry, true)}
                    >
                      <Eye size={17} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="project-file-action"
                    aria-label="Download"
                    title="Download"
                    disabled={entry.asset.state !== 'READY' || command.pending}
                    onClick={() => void open(entry)}
                  >
                    <Download size={17} aria-hidden="true" />
                  </button>
                  {project.permissions.canManageAccess && entry.canRemove && (
                    <button
                      type="button"
                      className="project-file-action project-file-remove"
                      aria-label="Remove"
                      title="Remove unused file"
                      disabled={command.pending}
                      onClick={() => setRemove(entry)}
                    >
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            title={
              search || type !== 'all' || state !== 'all'
                ? 'No matching files'
                : 'No project files'
            }
            description={
              search || type !== 'all' || state !== 'all'
                ? 'Try another search or reset the filters.'
                : 'Files uploaded through client content questions appear here.'
            }
          />
        )}
        {q.data && q.data.page.totalElements > 25 && (
          <div className="actions">
            <button
              className="secondary-button"
              disabled={page === 0 || q.isFetching}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>Page {page + 1}</span>
            <button
              className="secondary-button"
              disabled={
                q.isFetching ||
                !q.data ||
                (page + 1) * 25 >= q.data.page.totalElements
              }
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </QueryState>
      <ErrorNotice error={error || command.error} />
      {preview && (
        <Modal title={preview.name} onClose={() => setPreview(null)}>
          <img
            src={preview.url}
            alt={preview.name}
            onError={() => {
              setPreview(null)
              setError('Preview expired or unavailable. Try again.')
            }}
          />
        </Modal>
      )}
      <ConfirmDialog
        open={!!remove}
        title="Remove this file?"
        description={
          <>
            <p>
              Only unused files can be removed. Saved answers and immutable
              submissions are protected.
            </p>
            <ErrorNotice error={command.error} />
          </>
        }
        confirmLabel="Remove file"
        pending={command.pending}
        onCancel={() => setRemove(null)}
        onConfirm={() =>
          void (async () => {
            if (
              remove &&
              (await command.run(
                `${root}/assets/${remove.asset.id}`,
                undefined,
                'DELETE',
              ))
            ) {
              setRemove(null)
              void q.refetch()
            }
          })()
        }
      />
    </section>
  )
}
