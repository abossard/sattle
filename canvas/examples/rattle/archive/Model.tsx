import { Button, Checkbox, Field, Input, MessageBar, MessageBarBody, Select, Tab, TabList, Text, Textarea } from "@fluentui/react-components";
import { AddRegular, DeleteRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { valueKinds } from "../../../src/editor/gkql-language";
import "./model.css";

const fieldTypes = [...valueKinds, "Instant"];
type Property = { name: string; type: string };
type Definition = {
  sources: { name: string; adapter: string; rows: string }[];
  entities: { name: string; properties: Property[] }[];
  identities: { name: string; type: string; components: Property[] }[];
  relationships: { name: string; from: string; to: string }[];
};

export default function Model({ value, change, sources }: {
  value: string; change: (text: string) => void; sources: Record<string, Record<string, string>>;
}) {
  const [json, setJson] = useState(false);
  let model: Definition = { sources: [], entities: [], identities: [], relationships: [] };
  let error = "";
  try {
    if (value.trim()) model = JSON.parse(value);
    if (![model?.sources, model?.entities, model?.identities, model?.relationships].every(Array.isArray))
      error = "The model needs four lists. Check sources, entities, identities and relationships.";
    else if (model.sources.some(s => typeof s?.name !== "string" || s.adapter !== "record" || s.rows !== s.name || !Object.hasOwn(sources, s.name))
      || model.entities.some(e => typeof e?.name !== "string" || !Array.isArray(e.properties) ||
        e.properties.some(p => typeof p?.name !== "string" || typeof p.type !== "string"))
      || model.identities.some(i => typeof i?.name !== "string" || typeof i.type !== "string" ||
        i.components?.length !== 1 || i.components[0]?.name !== "tag" || i.components[0]?.type !== "Text")
      || model.relationships.some(r => typeof r?.name !== "string" || typeof r.from !== "string" || typeof r.to !== "string"))
      error = "Use JSON to edit this model. The form accepts the supplied record sources and one Text tag per identity.";
  } catch {
    error = "Complete the JSON before you use the form.";
  }
  const edit = (update: (next: Definition) => void) => {
    const next = structuredClone(model);
    update(next);
    change(JSON.stringify(next, null, 2) + "\n");
  };
  const types = error ? [] : model.entities.map(e => e.name).filter(Boolean);
  const selectType = (label: string, type: string, select: (name: string) => void) =>
    <Field size="small" label={label}>
      <Select size="small" value={type} onChange={(_, data) => select(data.value)}>
        <option value="">Select a type</option>
        {type && !types.includes(type) && <option value={type}>{type} (missing)</option>}
        {types.map((name, i) => <option key={i}>{name}</option>)}
      </Select>
    </Field>;
  return <div className="archive-model">
    <TabList size="small" aria-label="Model views" selectedValue={json || error ? "json" : "form"}
      onTabSelect={(_, data) => setJson(data.value === "json")}>
      <Tab value="form" disabled={!!error}>Form</Tab>
      <Tab value="json">JSON</Tab>
    </TabList>
    {json || error ? <div className="model-text">
      {error && <MessageBar intent="warning"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
      <Textarea aria-label="Model JSON" spellCheck={false} resize="none" value={value} onChange={(_, data) => change(data.value)} />
    </div> : <div className="model-form">
      <section aria-label="Record sources">
        <Text weight="semibold">Connect record sources</Text>
        {Object.entries(sources).map(([name, fields]) => <div className="model-source" key={name}>
          <Checkbox label={name} checked={model.sources.some(s => s.name === name)} onChange={(_, data) => edit(m => {
            if (data.checked) m.sources.push({ name, adapter: "record", rows: name });
            else m.sources = m.sources.filter(s => s.name !== name);
          })} />
          <code>{Object.entries(fields).map(([field, type]) => field + " " + type).join(" · ")}</code>
        </div>)}
      </section>
      <section aria-label="Entity types">
        <div className="model-heading">
          <Text weight="semibold">Entity types</Text>
          <Button size="small" icon={<AddRegular />} onClick={() => edit(m => m.entities.push({ name: "", properties: [] }))}>Add entity</Button>
        </div>
        {model.entities.map((entity, i) => <div className="model-entity" key={i} role="group" aria-label={"Entity " + (entity.name || i + 1)}>
          <div className="model-row">
            <Field size="small" label="Entity type">
              <Input size="small" value={entity.name} onChange={(_, data) => edit(m => { m.entities[i].name = data.value; })} />
            </Field>
            <Button size="small" icon={<AddRegular />} onClick={() =>
              edit(m => m.entities[i].properties.push({ name: "", type: "Text" }))}>Add field</Button>
            <Button size="small" appearance="subtle" icon={<DeleteRegular />} aria-label={"Remove entity " + entity.name}
              onClick={() => edit(m => m.entities.splice(i, 1))} />
          </div>
          {entity.properties.map((property, j) => <div key={j} className="model-row model-field">
            <Field size="small" label="Field name">
              <Input size="small" value={property.name} onChange={(_, data) => edit(m => { m.entities[i].properties[j].name = data.value; })} />
            </Field>
            <Field size="small" label="Field type">
              <Select size="small" value={property.type} onChange={(_, data) => edit(m => { m.entities[i].properties[j].type = data.value; })}>
                {!fieldTypes.includes(property.type) && <option value={property.type}>{property.type || "Select a type"}</option>}
                {fieldTypes.map(type => <option key={type}>{type}</option>)}
              </Select>
            </Field>
            <Button size="small" appearance="subtle" icon={<DeleteRegular />} aria-label={"Remove field " + property.name}
              onClick={() => edit(m => m.entities[i].properties.splice(j, 1))} />
          </div>)}
        </div>)}
      </section>
      <section aria-label="Identities">
        <div className="model-heading">
          <Text weight="semibold">Identities</Text>
          <Button size="small" icon={<AddRegular />} onClick={() =>
            edit(m => m.identities.push({ name: "", type: "", components: [{ name: "tag", type: "Text" }] }))}>Add identity</Button>
        </div>
        {model.identities.map((identity, i) => <div key={i} className="model-row" role="group" aria-label={"Identity " + (identity.name || i + 1)}>
          <Field size="small" label="Identity domain">
            <Input size="small" value={identity.name} onChange={(_, data) => edit(m => { m.identities[i].name = data.value; })} />
          </Field>
          {selectType("Entity type", identity.type, type => edit(m => { m.identities[i].type = type; }))}
          <code>tag Text</code>
          <Button size="small" appearance="subtle" icon={<DeleteRegular />} aria-label={"Remove identity " + identity.name}
            onClick={() => edit(m => m.identities.splice(i, 1))} />
        </div>)}
      </section>
      <section aria-label="Relationships">
        <div className="model-heading">
          <Text weight="semibold">Relationships</Text>
          <Button size="small" icon={<AddRegular />} onClick={() =>
            edit(m => m.relationships.push({ name: "", from: "", to: "" }))}>Add relationship</Button>
        </div>
        {model.relationships.map((relationship, i) => <div key={i} className="model-row" role="group" aria-label={"Relationship " + (relationship.name || i + 1)}>
          <Field size="small" label="Relationship type">
            <Input size="small" value={relationship.name} onChange={(_, data) => edit(m => { m.relationships[i].name = data.value; })} />
          </Field>
          {selectType("From", relationship.from, type => edit(m => { m.relationships[i].from = type; }))}
          {selectType("To", relationship.to, type => edit(m => { m.relationships[i].to = type; }))}
          <Button size="small" appearance="subtle" icon={<DeleteRegular />} aria-label={"Remove relationship " + relationship.name}
            onClick={() => edit(m => m.relationships.splice(i, 1))} />
        </div>)}
      </section>
    </div>}
  </div>;
}
