/*
 * Small shared parts of the 201 file tabs: Edit and Remove on a table row (Remove asks once more, in
 * place), and Cancel and Save under a form.
 */
import { useState } from 'react';
import { Button } from '../../components/ui/Button';

export function RowButtons({
  what,
  busy,
  onEdit,
  onRemove,
}: {
  /** What the row is, for screen readers. */
  what: string;
  busy: boolean;
  onEdit?: () => void;
  onRemove: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="danger" disabled={busy} onClick={onRemove} aria-label={`Yes, remove ${what}`}>
          Yes, remove
        </Button>
        <Button variant="secondary" onClick={() => setAsking(false)}>
          Keep
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {onEdit && (
        <Button variant="secondary" onClick={onEdit} aria-label={`Edit ${what}`}>
          Edit
        </Button>
      )}
      <Button
        variant="secondary"
        className="ml-4"
        onClick={() => setAsking(true)}
        aria-label={`Remove ${what}`}
      >
        Remove
      </Button>
    </div>
  );
}

export function FormButtons({
  onCancel,
  saving,
  saveLabel,
}: {
  onCancel: () => void;
  saving: boolean;
  /** Says what the button does, e.g. "Save position". */
  saveLabel: string;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" disabled={saving}>
        {saving ? 'Saving…' : saveLabel}
      </Button>
    </div>
  );
}
