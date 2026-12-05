/*
 * "Cancel application": asks for an optional reason, then cancels. Allowed only before anyone signs;
 * the server checks and says so if it is too late.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { applicationKeys, cancel } from './applications.api';

interface Props {
  applicationId: string | null;
  onClose: () => void;
}

export function CancelDialog({ applicationId, onClose }: Props) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const mutation = useMutation({
    mutationFn: (id: string) => cancel(id, reason),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      setReason('');
      onClose();
    },
  });
  return (
    <Modal title={`Cancel ${applicationId ?? ''}`} open={applicationId !== null} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">An application can be cancelled only before anyone signs it.</p>
        <TextField
          label="Reason (optional)"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <ErrorNote error={mutation.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
          <Button
            variant="danger"
            disabled={mutation.isPending || applicationId === null}
            onClick={() => applicationId !== null && mutation.mutate(applicationId)}
          >
            {mutation.isPending ? 'Cancelling…' : 'Cancel application'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
