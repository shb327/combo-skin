import { createSubmission } from '@/forms/submission'

export interface BugDraft {
  description: string
  contact: string
  /** The hidden field. */
  topic: string
}

/** The visit's bug report. */
export const bugReport = createSubmission<BugDraft>(
  { description: '', contact: '', topic: '' },
  ({ description, contact }) => !description.trim() && !contact.trim(),
)
