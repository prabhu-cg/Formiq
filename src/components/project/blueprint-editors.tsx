"use client";

import { ArrowDown, ArrowUp, Check, ChevronDown, Pencil, Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { MARKS, ProvenanceBadge, toMark } from "@/components/common/provenance";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FieldPath, ListPath } from "@/blueprint/edit";
import { cn } from "@/lib/utils";
import type { Blueprint, BlueprintItem, Source } from "@/schemas";

export type Edit = (fn: (bp: Blueprint) => Blueprint) => void;

const SOURCES: Source[] = ["confirmed", "inferred", "assumption"];

/** The provenance marker doubles as a control: click it to say whether the line is yours, inferred, or an assumption. */
export function SourceMenu({ value, onChange, subject }: { value: Source; onChange: (s: Source) => void; subject: string }) {
  const m = MARKS[toMark(value)];
  const Icon = m.icon;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${m.label}. Change status of: ${subject}`}
        title={`${m.hint}. Click to change.`}
        className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-[4px] px-1.5 text-xs leading-none font-bold outline-offset-2 hover:brightness-95", m.cls)}
      >
        <Icon className="size-3" strokeWidth={2.6} aria-hidden />
        {m.label}
        <ChevronDown className="size-2.5 opacity-70" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {SOURCES.map((s) => (
          <DropdownMenuItem key={s} onClick={() => onChange(s)} className="items-start">
            <ProvenanceBadge value={s} className="mt-0.5" />
            <span className="flex-1 text-xs text-muted-foreground">{MARKS[toMark(s)].hint}</span>
            {value === s && <Check className="size-4" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FieldEditor({
  label,
  hint,
  text,
  source,
  placeholder,
  multiline,
  onSave,
  onSource,
}: {
  label: string;
  hint?: string;
  text: string;
  source: Source;
  placeholder?: string;
  multiline?: boolean;
  onSave: (t: string) => void;
  onSource: (s: Source) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const uid = useId();
  const save = () => {
    if (draft.trim() !== text.trim()) onSave(draft);
    setEditing(false);
  };
  return (
    <div className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
      <div>
        <label htmlFor={editing ? uid : undefined} className="text-sm font-semibold">{label}</label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="min-w-0">
        {editing ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {multiline ? (
              <Textarea id={uid} value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={1200} autoFocus onKeyDown={(e) => e.key === "Escape" && setEditing(false)} />
            ) : (
              <Input id={uid} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1200} autoFocus placeholder={placeholder} onKeyDown={(e) => e.key === "Escape" && setEditing(false)} />
            )}
            <div className="flex gap-2">
              <Button type="submit" size="sm"><Check data-icon="inline-start" /> Save</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <div className="flex items-start gap-2">
            {text.trim() ? <SourceMenu value={source} onChange={onSource} subject={`${label}: ${text}`} /> : null}
            <p className={cn("min-w-0 flex-1 break-words", !text.trim() && "text-muted-foreground italic")}>{text.trim() || "Not provided yet"}</p>
            <Button variant="ghost" size="icon-sm" aria-label={text.trim() ? `Edit ${label}` : `Add ${label}`} onClick={() => (setDraft(text), setEditing(true))}>
              {text.trim() ? <Pencil /> : <Plus />}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ListEditor({
  label,
  hint,
  items,
  placeholder,
  addLabel = "Add",
  onAdd,
  onUpdate,
  onRemove,
  onMove,
  onSource,
  onResolve,
}: {
  label: string;
  hint?: string;
  items: BlueprintItem[];
  placeholder: string;
  addLabel?: string;
  onAdd: (t: string) => void;
  onUpdate: (id: string, t: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onSource: (id: string, s: Source) => void;
  onResolve?: (id: string, answer: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [resolveId, setResolveId] = useState<string | null>(null);
  const [resolveText, setResolveText] = useState("");
  const uid = useId();

  return (
    <div className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
      <div>
        <h4 className="text-sm font-semibold">{label}</h4>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="min-w-0">
        {items.length === 0 ? (
          <p className="text-muted-foreground italic">None yet</p>
        ) : (
          <ul className="space-y-1">
            {items.map((it, i) => (
              <li key={it.id} className="group rounded-md py-1 hover:bg-[var(--state-hover)] focus-within:bg-[var(--state-hover)]">
                {editId === it.id ? (
                  <form
                    className="flex flex-wrap gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUpdate(it.id, editText);
                      setEditId(null);
                    }}
                  >
                    <Input aria-label={`Edit ${label}`} value={editText} onChange={(e) => setEditText(e.target.value)} maxLength={1000} autoFocus className="min-w-48 flex-1" onKeyDown={(e) => e.key === "Escape" && setEditId(null)} />
                    <Button type="submit" size="sm">Save</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button>
                  </form>
                ) : resolveId === it.id && onResolve ? (
                  <form
                    className="space-y-2 px-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (resolveText.trim()) {
                        onResolve(it.id, resolveText);
                        setResolveId(null);
                        setResolveText("");
                      }
                    }}
                  >
                    <p className="text-sm font-semibold">{it.text}</p>
                    <div className="flex flex-wrap gap-2">
                      <Input aria-label={`Your answer to: ${it.text}`} value={resolveText} onChange={(e) => setResolveText(e.target.value)} placeholder="Your answer" autoFocus maxLength={900} className="min-w-48 flex-1" onKeyDown={(e) => e.key === "Escape" && setResolveId(null)} />
                      <Button type="submit" size="sm" disabled={!resolveText.trim()}>Add as requirement</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setResolveId(null)}>Cancel</Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-start gap-2 px-1">
                    <SourceMenu value={it.source} onChange={(s) => onSource(it.id, s)} subject={it.text} />
                    <p className="min-w-0 flex-1 break-words">{it.text}</p>
                    <div className="flex shrink-0 items-center">
                      {onResolve && (
                        <Button variant="outline" size="xs" className="mr-1" onClick={() => (setResolveId(it.id), setResolveText(""))}>Answer</Button>
                      )}
                      <Button variant="ghost" size="icon-xs" aria-label={`Move up: ${it.text}`} disabled={i === 0} onClick={() => onMove(it.id, -1)}><ArrowUp /></Button>
                      <Button variant="ghost" size="icon-xs" aria-label={`Move down: ${it.text}`} disabled={i === items.length - 1} onClick={() => onMove(it.id, 1)}><ArrowDown /></Button>
                      <Button variant="ghost" size="icon-xs" aria-label={`Edit: ${it.text}`} onClick={() => (setEditId(it.id), setEditText(it.text))}><Pencil /></Button>
                      <Button variant="ghost" size="icon-xs" aria-label={`Remove: ${it.text}`} onClick={() => onRemove(it.id)}><X /></Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) {
              onAdd(draft);
              setDraft("");
            }
          }}
        >
          <label htmlFor={uid} className="sr-only">{addLabel} {label.toLowerCase()}</label>
          <Input id={uid} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} maxLength={1000} className="h-8" />
          <Button type="submit" variant="outline" size="default" disabled={!draft.trim()}>
            <Plus data-icon="inline-start" /> {addLabel}
          </Button>
        </form>
      </div>
    </div>
  );
}

export type { FieldPath, ListPath };
