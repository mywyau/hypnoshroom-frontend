import { Buffer } from 'node:buffer'
import type { H3Event } from 'h3'
import { fromBuffer } from 'yauzl'
import { cvExtension, cvFileError, maxCvBytes } from '../../domain/applications/cv'

// Bound the entire multipart request before parsing, including requests without Content-Length.
export async function readCvForm(event: H3Event) {
  const contentType = getHeader(event, 'content-type') ?? ''
  if (!contentType.startsWith('multipart/form-data;')) throw createError({ statusCode: 415, statusMessage: 'Use the CV upload form.' })
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of event.node.req) {
    const bytes = Buffer.from(chunk)
    length += bytes.length
    if (length > maxCvBytes + 32768) throw createError({ statusCode: 413, statusMessage: 'Choose a CV up to 3 MB.' })
    chunks.push(bytes)
  }
  return new Response(new Uint8Array(Buffer.concat(chunks)), { headers: { 'Content-Type': contentType } }).formData()
    .catch(() => { throw createError({ statusCode: 400, statusMessage: 'Invalid upload form.' }) })
}

// Inspect the package directory without decompressing uploaded files.
function isWordPackage(bytes: Buffer): Promise<boolean> {
  return new Promise(resolve => {
    fromBuffer(bytes, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) return resolve(false)
      let document = false
      let contentTypes = false
      let macros = false
      zip.on('error', () => resolve(false))
      zip.on('entry', entry => {
        document ||= entry.fileName === 'word/document.xml'
        contentTypes ||= entry.fileName === '[Content_Types].xml'
        macros ||= entry.fileName.toLowerCase().endsWith('/vbaproject.bin')
        zip.readEntry()
      })
      zip.on('end', () => resolve(document && contentTypes && !macros))
      zip.readEntry()
    })
  })
}

export async function readCvFile(file: FormDataEntryValue | null) {
  if (!file || typeof file === 'string') throw createError({ statusCode: 400, statusMessage: 'Choose a CV to upload.' })
  const extension = cvExtension(file.name)
  const problem = cvFileError(file)
  if (problem || !extension) throw createError({ statusCode: 400, statusMessage: problem })
  const bytes = Buffer.from(await file.arrayBuffer())
  let valid: boolean
  if (extension === 'pdf') {
    valid = /^%PDF-\d\.\d/.test(bytes.subarray(0, 8).toString('ascii')) && bytes.subarray(-1024).includes('%%EOF')
  } else if (extension === 'doc') {
    valid = bytes.subarray(0, 8).equals(Buffer.from('d0cf11e0a1b11ae1', 'hex')) && bytes.includes(Buffer.from('WordDocument\0', 'utf16le'))
  } else {
    valid = await isWordPackage(bytes)
  }
  if (!valid) throw createError({ statusCode: 400, statusMessage: 'The file contents do not match the selected CV format.' })
  // Only the account owner sees the original name. Object paths always use generated identifiers.
  const leaf = file.name.split(/[\\/]/).pop() ?? ''
  const stem = leaf.replace(/\.[^.]+$/, '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 190) || 'CV'
  return { bytes, extension, filename: stem + '.' + extension }
}
