/*
 * The scanned papers of a 201 file: what is there (to download) and what is still missing. The officer
 * uploads a PDF or a photo up to 10 MB and removes wrong ones.
 */
import { useState } from 'react';
import {
  DOCUMENT_KIND_LABELS,
  DOCUMENT_KINDS,
  formatLongDate,
  MAX_DOCUMENT_BYTES,
  type DocumentKind,
  type RecordDto,
} from '@leave/shared';
import { AddButton } from '../../components/ui/AddButton';
import { DataTable } from '../../components/ui/DataTable';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { documentUrl, recordKeys, removeDocument, uploadDocument } from './records.api';
import { FormButtons, RowButtons } from './RowButtons';

interface UploadForm {
  kind: DocumentKind;
  title: string;
  documentDate: string;
  file: File | null;
}

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The file's bytes as base64, without the "data:…;base64," in front. */
function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('The file could not be read. Choose it again.'));
    reader.readAsDataURL(file);
  });
}

export function DocumentsPanel({
  who,
  record,
  canManage,
}: {
  who: string;
  record: RecordDto;
  canManage: boolean;
}) {
  const [form, setForm] = useState<UploadForm | null>(null);
  const upload = useSave(
    recordKeys.all,
    async ({ file, ...rest }: UploadForm) => {
      if (file === null) {
        throw new Error('Choose a file.');
      }
      await uploadDocument(who, { ...rest, base64: await toBase64(file) });
    },
    () => setForm(null),
  );
  const close = () => {
    setForm(null);
    upload.mutation.reset();
  };
  const remove = useSave(recordKeys.all, removeDocument, () => undefined);
  const tooBig = (form?.file?.size ?? 0) > MAX_DOCUMENT_BYTES;
  const start = (kind: DocumentKind) => setForm({ kind, title: '', documentDate: '', file: null });

  return (
    <section className="flex flex-col gap-3">
      {record.missing.length > 0 && (
        <div className="notice">
          <p>
            <b>Still missing ({record.missing.length}):</b>{' '}
            {record.missing.map((kind) => DOCUMENT_KIND_LABELS[kind]).join(', ')}.
            {!canManage && ' Give a copy to HR.'}
          </p>
        </div>
      )}
      {canManage && (
        <div className="flex justify-end">
          <AddButton label="Add paper" onClick={() => start(record.missing[0] ?? 'OTHER')} />
        </div>
      )}
      <ErrorNote error={remove.mutation.error} />
      <DataTable
        rows={record.documents}
        rowKey={(d) => d.documentId}
        emptyText="No papers uploaded yet."
        emptyAction={
          canManage && <AddButton label="Add paper" onClick={() => start(record.missing[0] ?? 'OTHER')} />
        }
        columns={[
          {
            header: 'Paper',
            cell: (d) => (
              <div>
                <p>{DOCUMENT_KIND_LABELS[d.kind]}</p>
                {d.title && <p className="text-xs text-muted">{d.title}</p>}
              </div>
            ),
          },
          { header: 'Dated', cell: (d) => (d.documentDate === '' ? '' : formatLongDate(d.documentDate)) },
          { header: 'Uploaded', cell: (d) => new Date(d.uploadedAt).toLocaleDateString('en-PH') },
          { header: 'Size', cell: (d) => fileSize(d.sizeBytes) },
          {
            header: ' ',
            cell: (d) => (
              <div className="flex flex-wrap gap-2">
                <a
                  href={documentUrl(d.documentId)}
                  download
                  className="btn"
                  aria-label={`Download ${DOCUMENT_KIND_LABELS[d.kind]}`}
                >
                  Download
                </a>
                {canManage && (
                  <RowButtons
                    what={DOCUMENT_KIND_LABELS[d.kind]}
                    busy={remove.mutation.isPending}
                    onRemove={() => remove.mutation.mutate(d.documentId)}
                  />
                )}
              </div>
            ),
          },
        ]}
      />
      <Modal title="Add paper" open={form !== null} onClose={close}>
        {form && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              upload.mutation.mutate(form);
            }}
          >
            <SelectField
              label="Kind of paper"
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value as DocumentKind })}
              options={DOCUMENT_KINDS.map((k) => ({ value: k, label: DOCUMENT_KIND_LABELS[k] }))}
            />
            <TextField
              label="File"
              type="file"
              required
              accept="application/pdf,image/png,image/jpeg"
              hint="PDF, PNG or JPEG, up to 10 MB"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
              error={tooBig ? 'The file is larger than 10 MB' : upload.fieldErrors.base64}
            />
            <TextField
              label="Title (optional)"
              maxLength={160}
              hint="For example: Administrative Officer IV appointment"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <TextField
              label="Date on the paper (optional)"
              type="date"
              value={form.documentDate}
              onChange={(e) => setForm({ ...form, documentDate: e.target.value })}
              error={upload.fieldErrors.documentDate}
            />
            <ErrorNote error={upload.mutation.error} />
            <FormButtons
              saveLabel="Upload paper"
              onCancel={close}
              saving={upload.mutation.isPending || tooBig}
            />
          </form>
        )}
      </Modal>
    </section>
  );
}
