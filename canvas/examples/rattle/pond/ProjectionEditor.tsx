import { FluentProvider, webDarkTheme } from "@fluentui/react-components";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import GkqlEditor from "../../../src/ui/editor/GkqlEditor";
import { file, type Study } from "./projection";

export default function ProjectionEditor({ study, save, close }: {
  study: Study; save: (text: string) => Promise<string | null>; close: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [local, setLocal] = useState(study.source);
  const [saving, setSaving] = useState(false);
  useEffect(() => { modal.current?.showModal(); }, []);
  const exit = () => {
    if (!saving && (local === study.source || confirm("Discard your changes to the food rule?"))) close();
  };
  return <dialog ref={modal} className="rule-modal" onCancel={e => { e.preventDefault(); exit(); }} aria-label="Projection editor">
    <div className="rule-title"><strong>Food rule</strong><span>Select the operation named food to change the limit. Check and store the rule before you debug it.</span>
      <button className="pond-icon" aria-label="Back to the pond" onClick={exit}><X /></button></div>
    <FluentProvider theme={webDarkTheme} style={{ minHeight: 0 }}>
      <GkqlEditor file={file} draft={study.draft} port={study.port} source={study.source}
        trace={study.trace} onEdit={setLocal} diagnostics={[]} store={async text => {
          setSaving(true);
          try { return await save(text); } finally { setSaving(false); }
        }} />
    </FluentProvider>
  </dialog>;
}
