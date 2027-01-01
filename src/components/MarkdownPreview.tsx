import ReactMarkdown from 'react-markdown'

// `node` is pulled out so react-markdown's AST node is never spread onto the DOM element.
const MARKDOWN_COMPONENTS = {
  ul: ({ node: _node, ...props }: any) => <ul className="ml-4 list-inside list-disc" {...props} />,
  ol: ({ node: _node, ...props }: any) => <ol className="ml-4 list-inside list-decimal" {...props} />,
  li: ({ node: _node, ...props }: any) => <li className="mb-1" {...props} />,
  // A `#` heading in the text becomes an h2: the page's one h1 is its PageHeader title.
  h1: ({ children }: any) => <h2 className="mb-3 mt-6 text-2xl font-bold">{children}</h2>,
  h2: ({ children }: any) => <h2 className="mb-3 mt-5 text-xl font-semibold">{children}</h2>,
  h3: ({ children }: any) => <h3 className="mb-2 mt-4 text-lg font-semibold">{children}</h3>,
  h4: ({ children }: any) => <h4 className="mb-2 mt-3 text-base font-medium text-muted-foreground">{children}</h4>,
  a: ({ href, children }: any) => (
    <a href={href} className="text-info underline underline-offset-2" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
}

// Markdown as a reader sees it, for the previews of the public pages and the privacy notices (spec 0078), so both look
// the same. Import it with `next/dynamic` only: the library behind it is big and only these two previews need it.
export default function MarkdownPreview({ text }: { text: string }) {
  return <ReactMarkdown components={MARKDOWN_COMPONENTS}>{text}</ReactMarkdown>
}
