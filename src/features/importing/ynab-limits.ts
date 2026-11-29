import { m } from '#/paraglide/messages'

export const maxSnapshotBytes = 32 * 1024 * 1024
export const maxImportRows = 150_000

// The import dialog shows this error's message instead of its generic failure.
export class UploadTooLargeError extends Error {
  constructor() {
    super(m.importing_upload_too_large())
    this.name = 'UploadTooLargeError'
  }
}
