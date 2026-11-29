export const cvTypes = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
} as const
export type CvExtension = keyof typeof cvTypes
export const cvAccept = '.pdf,.doc,.docx,' + Object.values(cvTypes).join(',')
export const maxCvBytes = 3 * 1024 * 1024

export function cvExtension(name: string): CvExtension | undefined {
  const extension = /\.(pdf|docx?)$/i.exec(name)?.[1].toLowerCase()
  if (extension === 'pdf' || extension === 'doc' || extension === 'docx') return extension
}

export function cvFileError(file: Pick<File, 'name' | 'size'>) {
  if (!cvExtension(file.name)) return 'Choose a PDF or Word document (.pdf, .doc or .docx).'
  if (!file.size || file.size > maxCvBytes) return 'Choose a non-empty CV up to 3 MB.'
  return ''
}

export interface SavedCv {
  id: string
  filename: string
}
