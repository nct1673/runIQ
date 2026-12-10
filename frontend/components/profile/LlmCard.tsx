"use client";

import { useState } from "react";

import { btnClass, CARD, Field, Input, SectionHead, Select } from "@/components/profile/Fields";

interface Provider {
  id: string;
  label: string;
  models: Record<string, string>; // id -> label
  default_model: string;
  needs_api_key: boolean;
  has_api_key: boolean;
}

export interface LlmSettings {
  provider: string;
  model: string;
  providers: Provider[];
}

export default function LlmCard({ initial }: { initial: LlmSettings }) {
  const [saved, setSaved] = useState(initial);
  const [providerId, setProviderId] = useState(initial.provider);
  const [model, setModel] = useState(initial.model);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const provider = saved.providers.find((p) => p.id === providerId) ?? saved.providers[0];
  // A model set in .env or saved earlier may not be a suggestion; keep it selectable.
  const extra = providerId === saved.provider ? [saved.model, provider.default_model] : [provider.default_model];
  const models = { ...Object.fromEntries(extra.map((m) => [m, m])), ...provider.models };

  function pickProvider(id: string) {
    const next = saved.providers.find((p) => p.id === id);
    if (!next) return;
    setProviderId(id);
    setModel(id === saved.provider ? saved.model : next.default_model);
    setApiKey(""); // a key typed for one provider must not be saved under another
    setStatus(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/profile/llm", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: providerId, model, api_key: apiKey || null }),
      });
      if (!res.ok) throw new Error();
      setSaved(await res.json());
      setApiKey("");
      setStatus({ ok: true, text: "Saved." });
    } catch {
      setStatus({ ok: false, text: "Couldn't save AI settings." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={CARD}>
      <SectionHead title="AI model">
        Used by the AI Coach. Saved separately from your profile and applied right away, without editing .env.
      </SectionHead>
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-x-5 gap-y-[18px] sm:grid-cols-2">
          <Field label="Provider" htmlFor="llm_provider">
            <Select
              id="llm_provider"
              value={providerId}
              onChange={pickProvider}
              options={saved.providers.map((p) => ({ value: p.id, label: p.label }))}
            />
          </Field>
          <Field
            label="Model"
            htmlFor="llm_model"
            help={providerId === "ollama" ? "The model must already be pulled in Ollama" : undefined}
          >
            <Select
              id="llm_model"
              value={model}
              onChange={setModel}
              options={Object.entries(models).map(([value, label]) => ({ value, label }))}
            />
          </Field>
          {provider.needs_api_key && (
            <Field
              label={`${provider.label} API key`}
              htmlFor="llm_api_key"
              help={provider.has_api_key ? "A key is set. Leave blank to keep it." : "No key set yet"}
            >
              <Input
                id="llm_api_key"
                type="password"
                autoComplete="new-password"
                placeholder={provider.has_api_key ? "••••••••" : "Paste your API key"}
                value={apiKey}
                onChange={setApiKey}
              />
            </Field>
          )}
        </div>
        <div className="mt-[18px] flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className={btnClass}>
            {saving ? "Saving..." : "Save AI settings"}
          </button>
          {status && <span className={"text-sm " + (status.ok ? "text-positive" : "text-negative")}>{status.text}</span>}
        </div>
      </form>
    </section>
  );
}
