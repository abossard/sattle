import type { Catalog } from "../core/catalog";
import { focusOf, verbFocus, wirePort, type GkqlProgram } from "./gkql";
import type { OperatorRows, Preview } from "./service";

export function debugGraphs(preview: Preview, projectionId: string, catalog?: Catalog) {
  const bound = catalog?.sources(projectionId, "producedBy").map((id) => catalog.name(id));
  return preview.graphs.filter((graph) => !graph.removed && (graph.operators?.length
    ? graph.operators.some(({ op }) => op.startsWith(projectionId + "/op:"))
    : bound?.includes(graph.id)));
}

export function debugSteps(program: GkqlProgram, projectionId: string, operators: readonly OperatorRows[], catalog?: Catalog) {
  const wires = catalog?.projectionGraph(projectionId).edges.filter((edge) => edge.kind === "wire")
    .sort((a, b) => a.toPort.localeCompare(b.toPort));
  const byFocus = new Map(program.verbs.map((verb) => [verbFocus(verb.id), verb]));
  const byOperator = new Map(operators.map((op) => [op.op, op]));
  const last = new Map<string, OperatorRows>();
  return operators.flatMap((operator) => {
    const focus = focusOf(program, projectionId, operator.op);
    const verb = focus && byFocus.get(focus);
    if (!verb) return [];
    const inputs = wires && catalog
      ? wires.filter((wire) => wire.to === operator.op).map((wire) => ({
        port: wire.toPort, from: catalog.name(wire.from), rows: byOperator.get(wire.from),
      }))
      : program.wires.filter((wire) => wire.to === verb.id).map((wire) => ({
        port: wirePort(wire), from: wire.from, rows: last.get(wire.from),
      }));
    last.set(verb.id, operator);
    return [{ focus, verb, operator, inputs }];
  });
}
