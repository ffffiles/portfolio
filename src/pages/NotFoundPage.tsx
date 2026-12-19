import { NOT_FOUND_META } from '../data/pageMeta'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export default function NotFoundPage() {
  useDocumentTitle(NOT_FOUND_META.title)

  return (
    <main className="w-full h-full flex flex-col items-center justify-center gap-[24px] px-6 bg-light cursor-auto">
      <h1 className="font-inter font-medium text-[40px] leading-[1.1] tracking-[-2px] text-[var(--surface-black)] text-center text-balance">
        This page doesn&apos;t exist.
      </h1>
      <a
        href="/"
        className="flex items-center bg-[var(--button-gray)] hover:bg-[var(--surface-elevation)] rounded-[4px] px-[12px] py-[13px] cursor-pointer no-underline transition-[background-color,transform] duration-150 ease-out active:scale-[0.96]"
      >
        <span className="font-inter font-semibold text-[14px] leading-none tracking-[-0.28px] text-[var(--surface-black)] whitespace-nowrap">
          Back to the home page
        </span>
      </a>
    </main>
  )
}
