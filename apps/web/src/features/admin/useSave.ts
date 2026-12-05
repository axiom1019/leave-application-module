/*
 * The save pattern every admin page uses: run the save, refresh the list it changes, then close the
 * pop-up. Field errors from the server come back by field name for the form to show.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/api';

export function useSave<Input, Result>(
  listKey: readonly string[],
  save: (input: Input) => Promise<Result>,
  done: () => void,
) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: listKey });
      await queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
      done();
    },
  });
  const fieldErrors: Record<string, string> = {};
  if (mutation.error instanceof ApiError) {
    for (const field of mutation.error.fields) {
      fieldErrors[field.path] = field.message;
    }
  }
  return { mutation, fieldErrors };
}
