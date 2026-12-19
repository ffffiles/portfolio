import { useEffect } from 'react'

/** Keeps the tab title right when moving between pages without a full reload. */
export function useDocumentTitle(title: string) {
  useEffect(() => { document.title = title }, [title])
}
