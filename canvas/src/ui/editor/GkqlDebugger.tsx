import { Badge, Button, Checkbox, Field, MessageBar, MessageBarBody, Select, Text, makeStyles, tokens } from "@fluentui/react-components";
import { ChevronLeft16Regular, ChevronRight16Regular, Play16Regular, Previous16Regular } from "@fluentui/react-icons";
import { useEffect, useMemo, useState } from "react";
import type { Catalog } from "../../core/catalog";
import { verbFocus, verbStyle, type GkqlProgram } from "../../editor/gkql";
import { debugGraphs, debugSteps } from "../../editor/gkql-debug";
import type { GkqlLanguage } from "../../editor/gkql-language";
import type { OperatorRows, OperatorSchema, Preview } from "../../editor/service";

const useStyles = makeStyles({
  panel: { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0, overflowWrap: "anywhere" },
  row: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px" },
  graph: { width: "100%", gridTemplateColumns: "max-content minmax(0, 1fr)" },
  grow: { flexGrow: 1, minWidth: 0 },
  small: { color: tokens.colorNeutralForeground2, fontSize: tokens.fontSizeBase200, lineHeight: tokens.lineHeightBase200 },
  sample: {
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
    "& summary": { cursor: "pointer", padding: "8px 0", fontSize: tokens.fontSizeBase200 },
  },
  table: {
    width: "100%", tableLayout: "fixed", borderCollapse: "collapse", marginTop: "4px", fontSize: tokens.fontSizeBase200,
    "& tr": { borderTop: `1px solid ${tokens.colorNeutralStroke2}` },
    "& th": { textAlign: "start", width: "43%", fontWeight: tokens.fontWeightSemibold, backgroundColor: tokens.colorNeutralBackground2, padding: "4px 6px" },
    "& td": { fontFamily: tokens.fontFamilyMonospace, whiteSpace: "pre-wrap", padding: "4px 6px" },
  },
});

function Rows({ label, rows, schema, expanded }: { label: string; rows: OperatorRows; schema?: OperatorSchema; expanded: boolean }) {
  const s = useStyles();
  const [index, setIndex] = useState(0);
  const row = rows.sample[index];
  return (
    <details className={s.sample} open={expanded}>
      <summary>
        <Text size={200} weight="semibold">{label}</Text> · {rows.truncated
          ? <Badge size="small" appearance="tint" color="warning">{rows.sample.length} of {rows.rows} rows</Badge>
          : `${rows.rows} ${rows.rows === "1" ? "row" : "rows"}`} · Weight {rows.weight}
      </summary>
      <div className={s.row}>
        {rows.sample.length > 1 && (
          <Select size="small" aria-label={`${label} row`} value={index} onChange={(_, d) => setIndex(Number(d.value))}>
            {rows.sample.map((_, i) => <option key={i} value={i}>Row {i + 1} of {rows.sample.length}</option>)}
          </Select>
        )}
        <Text size={200}>{row ? `Row weight ${row.weight}` : rows.rows === "0" ? "No rows." : "No sample."}</Text>
        {schema?.window && <Text size={200}>Window {schema.window}</Text>}
      </div>
      {rows.columns.length > 0 && (
        <table className={s.table} aria-label={`${label} columns`}>
          <tbody>{rows.columns.map((column) => {
            const { name, kind, type, item, required, unit, role, temporality, period } = schema?.columns.find((c) => c.name === column.name) ?? column;
            const info = [kind, type?.split(":").at(-1), item, unit, role === "events" && role, temporality, period, !required && "optional"].filter(Boolean).join(" · ");
            const value = row && Object.hasOwn(row.cells, name) ? row.cells[name] : undefined;
            return (
              <tr key={name}>
                <th scope="row" title={type ?? undefined}>{name}{row && info && <Text size={100} weight="regular" block>{info}</Text>}</th>
                <td>{!row ? info : value === undefined ? <em className={s.small}>No value</em> : value === "" ? '""' : value}</td>
              </tr>
            );
          })}</tbody>
        </table>
      )}
    </details>
  );
}

export function GkqlDebugger({ program, projectionId, preview, focus, select, graph, onGraph, language, catalog, schemas, breakpoints, toggle }: {
  breakpoints: ReadonlySet<string>; toggle: (op: string) => void;
  program: GkqlProgram; projectionId: string; preview: Preview; focus: string | null; select: (focus: string) => void;
  graph: string; onGraph: (name: string) => void; language?: GkqlLanguage; catalog?: Catalog; schemas?: Readonly<Record<string, readonly OperatorSchema[]>>;
}) {
  const s = useStyles();
  const graphs = debugGraphs(preview, projectionId, catalog);
  const current = graphs.find((g) => g.id === graph) ?? graphs[0];
  const steps = useMemo(() => debugSteps(program, projectionId, current?.operators ?? [], catalog), [program, projectionId, current, catalog]);
  const [cursor, setCursor] = useState(0);
  const index = !focus ? 0 : steps[cursor]?.focus === focus ? cursor : steps.findIndex((step) => step.focus === focus);
  const step = steps[index];
  const verb = step?.verb ?? program.verbs.find((v) => verbFocus(v.id) === focus);
  const sink = !!verb && verbStyle(verb.verb, language) === "output";
  const last = steps.length - 1;
  const stop = steps.findIndex((item, i) => i > index && breakpoints.has(item.operator.op));
  const { scope } = preview;
  const schema = (op: OperatorRows) => schemas?.[projectionId]?.find((entry) => entry.op === op.op);
  const go = (i: number) => {
    setCursor(i);
    select(steps[i].focus);
  };
  useEffect(() => {
    if (!focus && step) select(step.focus);
  }, [focus, step, select]);
  return (
    <section aria-label="Step debugger" className={s.panel}>
      {preview.diagnostics.map((d, i) => (
        <MessageBar key={i} intent={d.severity === "error" ? "error" : "warning"}><MessageBarBody>{d.code} · {d.message}</MessageBarBody></MessageBar>
      ))}
      {!scope.complete && <MessageBar intent="warning"><MessageBarBody>Partial replay. The engine read {scope.rows} of {scope.totalRows} input rows.</MessageBarBody></MessageBar>}
      {!current && (catalog || !preview.graphs.some((g) => !g.removed && !g.operators)) ? (
        <Text>No graph in the preview uses this projection.</Text>
      ) : !current?.operators ? (
        <Text>The preview has no operator data.</Text>
      ) : !current.operators.length ? (
        <Text>The engine has no operators for {current.id}.</Text>
      ) : !steps.length ? (
        <Text>The operators in this preview do not match the operations in the editor.</Text>
      ) : (
        <>
          <div className={s.row}>
            {graphs.length > 1
              ? <Field className={s.graph} label="Graph instance" size="small" orientation="horizontal">
                <Select value={current.id} onChange={(_, d) => onGraph(d.value)}>{graphs.map((g) => <option key={g.id}>{g.id}</option>)}</Select>
              </Field>
              : <Text weight="semibold">{current.id}</Text>}
            <Text className={s.small}>After replay · {scope.rows} input {scope.rows === "1" ? "row" : "rows"}{scope.cut && ` · Cut ${scope.cut}`}</Text>
          </div>
          <Select size="small" aria-label="Replay step" value={index} onChange={(_, d) => go(Number(d.value))}>
            {index < 0 && <option disabled value={-1}>Select an operator</option>}
            {steps.map(({ operator }, i) => (
              <option key={operator.op} value={i}>{breakpoints.has(operator.op) ? "● " : ""}{i + 1}. {operator.name} · {operator.kind}</option>
            ))}
          </Select>
          <div className={s.row}>
            <Button size="small" aria-label="Restart" title="Restart" icon={<Previous16Regular />} disabled={index === 0} onClick={() => go(0)} />
            <Button size="small" aria-label="Previous step" icon={<ChevronLeft16Regular />} disabled={index <= 0} onClick={() => go(index - 1)}>Previous</Button>
            <Button size="small" aria-label="Next step" icon={<ChevronRight16Regular />} iconPosition="after" disabled={index >= last} onClick={() => go(index + 1)}>Next</Button>
            <Button size="small" appearance="primary" icon={<Play16Regular />} disabled={index >= last} title={stop < 0 ? "Continue to the last step" : `Continue to ${steps[stop].verb.id}`} onClick={() => go(stop < 0 ? last : stop)}>Continue</Button>
          </div>
          {!step ? (
            <Text>{verb ? `The preview has no separate operator for ${verb.id}${verb.source ? ` from ${verb.source}` : ""}.` : "Select an operation to inspect its rows."}</Text>
          ) : (
            <>
              <div className={s.row}>
                <div role="status" className={s.grow}>
                  <Text weight="semibold" block>{step.verb.id} · {step.verb.verb}</Text>
                  <Text className={s.small}>Step {index + 1} of {steps.length}</Text>
                </div>
                <Checkbox label="Breakpoint" checked={breakpoints.has(step.operator.op)} onChange={() => toggle(step.operator.op)} />
              </div>
              <div key={`${current.id}/${step.operator.op}`}>
                {step.inputs.map(({ port, from, rows }, i) => {
                  const label = port === "in" ? `Input · ${from}` : `Input · ${port} · ${from}`;
                  return rows
                    ? <Rows key={i} label={label} rows={rows} schema={schema(rows)} expanded={sink} />
                    : <Text key={i} className={s.small} block>{label} · No sample.</Text>;
                })}
                {sink
                  ? <Text size={200} block>This operation has no row output.</Text>
                  : <Rows label="Output" rows={step.operator} schema={schema(step.operator)} expanded />}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
