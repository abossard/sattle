// A document graph (engine 3.4) as a page: the Markdown the engine renders at the revision the timeline shows, in Fluent components.
// A revision is immutable, so each is fetched once; the head moves with the event stream (the graph version changes, the view asks again).
import { Badge, MessageBar, MessageBarBody, Spinner, Subtitle1, Subtitle2, Body1Strong, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, Title1, Title2, Title3, makeStyles, tokens } from "@fluentui/react-components";
import { useEffect, useState } from "react";
import { parseDocument, previewBlocks, type DocBlock } from "../core/markdown";
import type { DocumentText } from "../source/types";
import { useStore } from "../state/store";
import { useWorkspace } from "./common";

const useStyles = makeStyles({
  root: { overflow: "auto", minWidth: 0, minHeight: 0, padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL}`, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", alignContent: "start", rowGap: tokens.spacingVerticalM },
  page: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", rowGap: tokens.spacingVerticalM, maxWidth: "960px" },
  cell: { whiteSpace: "normal", overflowWrap: "anywhere" },
  list: { margin: 0, paddingLeft: tokens.spacingHorizontalXL, display: "grid", rowGap: tokens.spacingVerticalXS },
  meta: { display: "flex", alignItems: "center", columnGap: tokens.spacingHorizontalS, flexWrap: "wrap" },
});

const HEADINGS = [Title1, Title2, Title3, Subtitle1, Subtitle2, Body1Strong] as const;
const COMPACT_HEADINGS = [Subtitle1, Subtitle2, Body1Strong, Body1Strong, Body1Strong, Body1Strong] as const;

function Block({ b, compact }: { b: DocBlock; compact: boolean }) {
  const s = useStyles();
  switch (b.kind) {
    case "heading": { const H = (compact ? COMPACT_HEADINGS : HEADINGS)[Math.min(b.level, 6) - 1]; return <H as={`h${Math.min(b.level, 6)}` as "h1"}>{b.text}</H>; }
    case "paragraph": return <Text as="p">{b.text}</Text>;
    case "list": return <ul className={s.list}>{b.items.map((t, i) => <li key={i}><Text>{t}</Text></li>)}</ul>;
    case "table": {
      // the engine always writes four columns; a column that is empty in the header and every row is not shown
      const used = b.header.map((h, c) => !!h || b.rows.some((r) => !!r[c]));
      return (
        <Table aria-label={b.header.filter(Boolean).join(", ")} size={compact ? "extra-small" : "small"}>
          <TableHeader><TableRow>{b.header.map((h, c) => used[c] && <TableHeaderCell key={c} className={s.cell}>{h}</TableHeaderCell>)}</TableRow></TableHeader>
          <TableBody>{b.rows.map((r, i) => <TableRow key={i}>{r.map((v, c) => used[c] && <TableCell key={c} className={s.cell}>{v}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      );
    }
  }
}

/** `compact`: the head of the document in smaller type, for a tile of the graph space. */
export function DocumentView({ graph, compact = false }: { graph: string; compact?: boolean }) {
  const s = useStyles();
  const ws = useWorkspace(graph);
  const hist = ws?.history(graph);
  const revision = hist ? hist.revisionAt(hist.cursor) : undefined;
  // the document with the graph it belongs to: another graph at the same revision number is another document
  const [held, setHeld] = useState<{ graph: string; asked: string; doc: DocumentText | null } | null>(null);
  const [error, setError] = useState("");
  const source = ws?.source;
  const quiet = useStore((x) => x.start.t === "question");
  useEffect(() => {
    if (!source?.document || revision === undefined) return;
    let current = true;
    source.document(graph, revision).then(
      (d) => { if (current) { setHeld({ graph, asked: revision, doc: d }); setError(d ? "" : `${graph} is not a document`); } },
      (e: Error) => { if (current) { setHeld(null); setError(e.message); } },
    );
    return () => { current = false; };
  }, [source, graph, revision]);
  if (!source?.document) return <div className={s.root}><MessageBar intent="info"><MessageBarBody>This source does not render documents.</MessageBarBody></MessageBar></div>;
  const mine = held?.graph === graph ? held : null;
  // a source that has the document at one revision answers with that one
  const only = mine?.doc && mine.doc.revision !== mine.asked ? mine.doc.revision : null;
  const doc = only === null ? mine?.doc ?? null : null;
  const all = doc ? parseDocument(doc.markdown) : [];
  const { blocks, cut } = compact ? previewBlocks(all) : { blocks: all, cut: false };
  const shown = mine?.asked === revision;
  return (
    <section className={s.root} aria-label={`Document ${graph}`} aria-busy={!shown && !error}>
      {!compact && <div className={s.meta}>
        <Badge appearance="outline" color="informative">revision {revision}</Badge>
        {doc && !quiet && <Badge appearance="outline" color="informative" title={doc.digest}>{doc.digest.slice(0, 19)}…</Badge>}
        {!shown && !error && <Spinner size="tiny" label="Rendering" />}
      </div>}
      {compact && !shown && !error && <Spinner size="tiny" label="Rendering" />}
      {only !== null && <Text as="p">This source has the document only for revision {only}. Move the time to revision {only} to read the document.</Text>}
      {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
      {doc && !error && (blocks.length ? <article className={s.page}>{blocks.map((b, i) => <Block key={i} b={b} compact={compact} />)}{cut && <Text size={200}>…</Text>}</article> : <Text>The document is empty at revision {revision}.</Text>)}
    </section>
  );
}
