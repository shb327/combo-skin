import { useEffect } from 'react'
import { pageTitle, type Page } from './titles'

/** Sets `document.title` to the page's title, the one its prerendered HTML has. */
export function useDocumentTitle(page: Page): void {
  const title = pageTitle(page)
  useEffect(() => {
    document.title = title
  }, [title])
}
