import { Fragment, type ReactNode } from "react";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Transforme un sous-ensemble sûr de Markdown en HTML (gras, italique, code, liens interdits). */
function inline(text: string): string {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(^|[\s(])_([^_]+)_(?=[\s.,;:!?)]|$)/g, "$1<em>$2</em>");
  return html;
}

/** Rendu Markdown simple et échappé, suffisant pour les réponses du copilote. */
export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let key = 0;

  const flushList = () => {
    if (list.length === 0) return;
    blocks.push(
      <ul className="md-list" key={`ul-${key++}`}>
        {list.map((item, index) => (
          <li key={index} dangerouslySetInnerHTML={{ __html: inline(item) }} />
        ))}
      </ul>,
    );
    list = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      list.push(bullet[1]);
      continue;
    }
    flushList();
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    blocks.push(
      <p className={heading ? "md-heading" : "md-p"} key={`p-${key++}`} dangerouslySetInnerHTML={{ __html: inline(heading ? heading[1] : line) }} />,
    );
  }
  flushList();

  return <div className="markdown">{blocks.length > 0 ? blocks : <Fragment />}</div>;
}
