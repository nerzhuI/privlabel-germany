"use client";

import {
  CircleCheck,
  FileUp,
  ListChecks,
  Send,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import {
  commitBatchAction,
  dhlResultAction,
  removeFromBatchAction,
  uploadBatchPdf,
  type BatchCommitState,
  type DhlResultState,
  type LabelFormState,
} from "@/app/admin/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { StatusBadge } from "@/lib/status";

export function BatchPdfForm({
  batchId,
  hasPdf,
}: {
  batchId: string;
  hasPdf: boolean;
}) {
  const [state, action, pending] = useActionState<LabelFormState, FormData>(
    uploadBatchPdf,
    {},
  );
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={batchId} />
      <input
        type="file"
        name="pdf"
        required
        accept="application/pdf"
        className="input file:mr-3 file:rounded-lg file:border-0 file:bg-mint/10 file:px-3 file:py-1 file:text-mint"
      />
      {state.error && (
        <p className="flex items-center gap-2 text-sm text-danger">
          <TriangleAlert className="h-4 w-4" /> {state.error}
        </p>
      )}
      <SubmitButton
        className={hasPdf ? "btn-secondary" : "btn-primary"}
        pendingText="Lade hoch …"
        pending={pending}
      >
        <FileUp className="h-4 w-4" />{" "}
        {hasPdf ? "Anderes PDF hochladen" : "PDF hochladen"}
      </SubmitButton>
    </form>
  );
}

export type AssignRow = {
  orderId: string;
  pos: number;
  status: string;
  product: string;
  name: string;
  address: string;
  shipmentNo: string;
  page: number | null;
  source: "match" | "position" | "none";
  /** false = Päckchen, Sendungsnummer optional */
  tracking: boolean;
};

const SOURCE = {
  match: { text: "erkannt", cls: "text-jade" },
  position: { text: "nach Reihenfolge", cls: "text-yellow-300/80" },
  none: { text: "bitte wählen", cls: "text-danger" },
};

export function AssignForm({
  batchId,
  rows,
  pageCount,
  canCommit,
}: {
  batchId: string;
  rows: AssignRow[];
  pageCount: number;
  canCommit: boolean;
}) {
  const [state, action, pending] = useActionState<BatchCommitState, FormData>(
    commitBatchAction,
    {},
  );
  const pages = Array.from({ length: pageCount }, (_, i) => i + 1);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={batchId} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-mint/10 text-xs uppercase tracking-wider text-mint/40">
            <tr>
              <th className="py-2 pr-3 font-medium">#</th>
              <th className="py-2 pr-3 font-medium">Empfänger</th>
              <th className="py-2 pr-3 font-medium">Seite</th>
              <th className="py-2 pr-3 font-medium">Sendungsnummer</th>
              <th className="py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const editable = r.status === "PAID" && canCommit;
              return (
                <tr
                  key={r.orderId}
                  className="border-b border-mint/5 align-top last:border-0"
                >
                  <td className="py-3 pr-3 text-mint/40">{r.pos}</td>
                  <td className="py-3 pr-3">
                    <Link
                      href={`/admin/orders/${r.orderId}`}
                      className="font-medium text-mint hover:underline"
                    >
                      {r.name}
                    </Link>
                    <p className="text-xs text-mint/45">
                      {r.address} · {r.product}
                    </p>
                  </td>
                  {editable ? (
                    <>
                      <td className="py-3 pr-3">
                        <input type="hidden" name="orderId" value={r.orderId} />
                        <input
                          type="hidden"
                          name={`pos_${r.orderId}`}
                          value={r.pos}
                        />
                        {!r.tracking && (
                          <input
                            type="hidden"
                            name={`opt_${r.orderId}`}
                            value="1"
                          />
                        )}
                        <select
                          name={`page_${r.orderId}`}
                          defaultValue={r.page ?? ""}
                          className="input w-24 py-1.5"
                        >
                          <option value="">–</option>
                          {pages.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <p className={`mt-1 text-xs ${SOURCE[r.source].cls}`}>
                          {SOURCE[r.source].text}
                          {r.page && (
                            <>
                              {" · "}
                              <a
                                href={`/api/admin/batches/${batchId}/pdf#page=${r.page}`}
                                target="_blank"
                                className="underline"
                              >
                                ansehen
                              </a>
                            </>
                          )}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <input
                          name={`no_${r.orderId}`}
                          defaultValue={r.shipmentNo}
                          placeholder={
                            r.tracking
                              ? "Sendungsnummer"
                              : "optional (Päckchen)"
                          }
                          className="input w-56 py-1.5 font-mono text-xs"
                        />
                      </td>
                      <td className="py-3">
                        <span className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 text-xs text-mint/60">
                            <input
                              type="checkbox"
                              name={`use_${r.orderId}`}
                              defaultChecked={!!r.page}
                              className="accent-jade"
                            />
                            freigeben
                          </label>
                          <button
                            type="submit"
                            formAction={removeFromBatchAction}
                            formNoValidate
                            name="removeId"
                            value={r.orderId}
                            title="Aus dem Sammelauftrag nehmen (z. B. wenn DHL die Zeile abgelehnt hat). Die Bestellung wartet dann wieder auf ein Label."
                            className="text-mint/30 transition hover:text-danger"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-3 pr-3 text-mint/40">–</td>
                      <td className="py-3 pr-3 font-mono text-xs text-mint/70">
                        {r.status === "PAID" ? "" : r.shipmentNo}
                      </td>
                      <td className="py-3">
                        <StatusBadge status={r.status} />
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {state.error && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          <p className="flex items-center gap-2">
            <TriangleAlert className="h-4 w-4" /> {state.error}
          </p>
          {state.errors?.length ? (
            <ul className="mt-1 list-disc pl-6">
              {state.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      {!!state.done && !pending && (
        <p className="flex items-center gap-2 text-sm text-jade">
          <CircleCheck className="h-4 w-4" /> {state.done}{" "}
          {state.done === 1 ? "Label" : "Labels"} freigegeben. Die Kunden sehen
          sie jetzt auf ihrer Bestellseite.
        </p>
      )}

      {canCommit && (
        <SubmitButton pendingText="Gebe frei …" pending={pending}>
          <Send className="h-4 w-4" /> Ausgewählte Labels freigeben
        </SubmitButton>
      )}
    </form>
  );
}

/** Ergebnisseite der DHL Online Frankierung einfügen, abgleichen und abgelehnte Zeilen rausnehmen. */
export function DhlResultForm({ batchId }: { batchId: string }) {
  const [state, action, pending] = useActionState<DhlResultState, FormData>(
    dhlResultAction,
    {},
  );
  const p = state.preview;

  if (state.applied && !pending) {
    return (
      <p className="flex items-start gap-2 text-sm text-jade">
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {state.applied.kept} bleiben im Sammelauftrag. {state.applied.removed}{" "}
          {state.applied.removed === 1
            ? "Bestellung wurde"
            : "Bestellungen wurden"}{" "}
          herausgenommen und stehen in der Bestellübersicht weiter als „Label
          offen“, markiert mit „DHL abgelehnt“.
        </span>
      </p>
    );
  }

  return (
    <>
        <form action={action} className="space-y-3">
          <input type="hidden" name="id" value={batchId} />
          <textarea
            name="result"
            rows={p ? 3 : 5}
            defaultValue={state.text}
            key={state.text ? "filled" : "empty"}
            placeholder={
              "Komplette DHL-Seite nach dem Import kopieren und hier einfügen, z. B.:\n9 Sendungen wurden erfolgreich importiert. 6 Sendungen konnten nicht importiert werden.\n2 kg - Paket … Empfänger …"
            }
            className="input min-h-0 font-mono text-xs"
          />
          {state.error && (
            <p className="flex items-center gap-2 text-sm text-danger">
              <TriangleAlert className="h-4 w-4" /> {state.error}
            </p>
          )}
          {p && (
            <div className="space-y-3 rounded-xl border border-mint/10 bg-ink-900/40 p-4 text-sm">
              {p.problems.map((x) => (
                <p key={x} className="flex items-start gap-2 text-danger">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {x}
                </p>
              ))}
              <div>
                <p className="font-medium text-mint">
                  Bei DHL importiert: {p.imported.length}
                </p>
              </div>
              <div>
                <p className="font-medium text-danger">
                  Nicht importiert, werden herausgenommen: {p.rejected.length}
                </p>
                <ul className="mt-1 space-y-0.5 text-mint/70">
                  {p.rejected.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              {p.unmatched.length > 0 && (
                <div>
                  <p className="font-medium text-mint/70">
                    Im DHL-Text, aber keiner Bestellung zugeordnet:
                  </p>
                  <ul className="mt-1 space-y-0.5 text-mint/50">
                    {p.unmatched.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <SubmitButton
              className={p ? "btn-secondary" : "btn-primary"}
              pendingText="Gleiche ab …"
              pending={pending}
            >
              <ListChecks className="h-4 w-4" />{" "}
              {p ? "Neu abgleichen" : "Abgleichen"}
            </SubmitButton>
            {p && p.rejected.length > 0 && (
              // Eigenes Formular für die Bestätigung, damit "apply" sicher mitgeschickt wird
              <button
                type="submit"
                form={`apply-${batchId}`}
                disabled={pending}
                className="btn-danger"
              >
                <X className="h-4 w-4" /> {p.rejected.length} herausnehmen
              </button>
            )}
          </div>
        </form>
        {p && p.rejected.length > 0 && (
          <form
            id={`apply-${batchId}`}
            action={action}
            onSubmit={(e) => {
              if (
                !window.confirm(
                  `${p.rejected.length} Bestellungen aus dem Sammelauftrag nehmen? Sie bleiben offen und werden als „DHL abgelehnt“ markiert.`,
                )
              )
                e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={batchId} />
            <input type="hidden" name="apply" value="1" />
            <input type="hidden" name="result" value={state.text ?? ""} />
          </form>
        )}
    </>
  );
}
