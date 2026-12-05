/*
 * Shows what went wrong with the last request, in red, using the server's own plain-English message
 * (ApiError). Renders nothing when there is no error.
 */
export function ErrorNote({ error }: { error: unknown }) {
  if (error === null || error === undefined) {
    return null;
  }
  const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  return (
    <p role="alert" className="form-err">
      {message}
    </p>
  );
}
