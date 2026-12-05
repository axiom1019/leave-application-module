/*
 * "Print form" and "Download PDF" for one application, as in the GAS app's application window. The
 * form shows every signature recorded so far. A failed print shows its message under the buttons.
 */
import { useMutation } from '@tanstack/react-query';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { printHtml } from '../../lib/print';
import { getForm, pdfUrl } from './applications.api';

export function PrintButtons({ applicationId }: { applicationId: string }) {
  const print = useMutation({
    mutationFn: () => getForm(applicationId),
    onSuccess: (form) => printHtml(form.html),
  });
  return (
    <>
      <button type="button" className="btn" onClick={() => print.mutate()} disabled={print.isPending}>
        {print.isPending ? 'Preparing…' : 'Print form'}
      </button>
      <a href={pdfUrl(applicationId)} download className="btn">
        Download PDF
      </a>
      {print.error ? (
        <div className="basis-full">
          <ErrorNote error={print.error} />
        </div>
      ) : null}
    </>
  );
}
